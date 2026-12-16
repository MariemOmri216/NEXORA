import { and, asc, eq, inArray, ne } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import QRCode from 'qrcode';
import { db } from '../db/index.js';
import {
  bookingSeats,
  bookings,
  competitions,
  events,
  payments,
  seats,
  stadiumSections,
  stadiums,
  teams,
  tickets,
  users,
} from '../db/schema.js';
import { eventPrice } from '../../shared/layout.js';
import type {
  BookingDto,
  BookingSeatDto,
  BookingStatus,
  PaymentProvider,
  PaymentStatus,
  SeatCategory,
  TicketDto,
  TierKey,
} from '../../shared/types.js';
import { HttpError, randomCode } from '../lib/util.js';
import { expireStaleBookings, getEventCard } from './events.js';
import { appUrl, getStripe, isStripeEnabled } from './payments.js';

const MAX_SEATS_PER_BOOKING = 8;
const HOLD_MINUTES = 30;

const homeTeams = alias(teams, 'home_team');
const awayTeams = alias(teams, 'away_team');

export async function getBookingDto(bookingId: number): Promise<BookingDto | null> {
  const [b] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
  if (!b) return null;

  const seatRows = await db
    .select({
      id: bookingSeats.id,
      seatId: bookingSeats.seatId,
      priceCents: bookingSeats.priceCents,
      row: seats.rowLabel,
      number: seats.seatNumber,
      sectionCode: stadiumSections.code,
      sectionCategory: stadiumSections.category,
      tier: stadiumSections.tier,
    })
    .from(bookingSeats)
    .innerJoin(seats, eq(bookingSeats.seatId, seats.id))
    .innerJoin(stadiumSections, eq(seats.sectionId, stadiumSections.id))
    .where(eq(bookingSeats.bookingId, bookingId))
    .orderBy(asc(stadiumSections.sortOrder), asc(seats.rowLabel), asc(seats.seatNumber));

  const seatsDto: BookingSeatDto[] = seatRows.map((s) => ({
    id: s.id, seatId: s.seatId, sectionCode: s.sectionCode, sectionCategory: s.sectionCategory as SeatCategory,
    tier: s.tier as TierKey, row: s.row, number: s.number, priceCents: s.priceCents,
  }));

  const [pay] = await db
    .select()
    .from(payments)
    .where(eq(payments.bookingId, bookingId))
    .orderBy(asc(payments.id));

  const event = await getEventCard(b.eventId).catch(() => undefined);
  const ticketDtos = b.status === 'confirmed' ? await getTicketsForUser(b.userId, bookingId) : [];

  return {
    id: b.id,
    reference: b.reference,
    eventId: b.eventId,
    status: b.status as BookingStatus,
    totalCents: b.totalCents,
    currency: b.currency,
    expiresAt: b.expiresAt.toISOString(),
    createdAt: b.createdAt.toISOString(),
    event,
    seats: seatsDto,
    payment: pay
      ? { id: pay.id, provider: pay.provider as PaymentProvider, status: pay.status as PaymentStatus, amountCents: pay.amountCents }
      : null,
    tickets: ticketDtos,
  };
}

export async function getTicketsForUser(userId: number, bookingId?: number): Promise<TicketDto[]> {
  const rows = await db
    .select({
      ticket: tickets,
      seat: seats,
      section: stadiumSections,
      event: events,
      stadium: stadiums,
      competition: competitions,
      home: homeTeams,
      away: awayTeams,
    })
    .from(tickets)
    .innerJoin(bookingSeats, eq(tickets.bookingSeatId, bookingSeats.id))
    .innerJoin(seats, eq(bookingSeats.seatId, seats.id))
    .innerJoin(stadiumSections, eq(seats.sectionId, stadiumSections.id))
    .innerJoin(events, eq(tickets.eventId, events.id))
    .innerJoin(stadiums, eq(events.stadiumId, stadiums.id))
    .innerJoin(competitions, eq(events.competitionId, competitions.id))
    .innerJoin(homeTeams, eq(events.homeTeamId, homeTeams.id))
    .innerJoin(awayTeams, eq(events.awayTeamId, awayTeams.id))
    .where(bookingId ? and(eq(tickets.userId, userId), eq(tickets.bookingId, bookingId)) : eq(tickets.userId, userId))
    .orderBy(asc(events.kickoffAt), asc(stadiumSections.sortOrder), asc(seats.rowLabel), asc(seats.seatNumber));

  return Promise.all(
    rows.map(async (r) => ({
      id: r.ticket.id,
      ticketCode: r.ticket.ticketCode,
      bookingId: r.ticket.bookingId,
      eventId: r.ticket.eventId,
      seatId: r.ticket.seatId,
      sectionCode: r.section.code,
      sectionCategory: r.section.category as SeatCategory,
      tier: r.section.tier as TierKey,
      row: r.seat.rowLabel,
      number: r.seat.seatNumber,
      eventTitle: r.event.title,
      eventSlug: r.event.slug,
      kickoffAt: r.event.kickoffAt.toISOString(),
      stadiumName: r.stadium.name,
      stadiumCity: r.stadium.city,
      homeTeam: {
        id: r.home.id, name: r.home.name, shortName: r.home.shortName, city: r.home.city,
        primaryColor: r.home.primaryColor, secondaryColor: r.home.secondaryColor,
      },
      awayTeam: {
        id: r.away.id, name: r.away.name, shortName: r.away.shortName, city: r.away.city,
        primaryColor: r.away.primaryColor, secondaryColor: r.away.secondaryColor,
      },
      competitionName: r.competition.name,
      qrDataUrl: await makeQr(r.ticket.ticketCode),
      createdAt: r.ticket.createdAt.toISOString(),
    })),
  );
}

export function makeQr(ticketCode: string): Promise<string> {
  return QRCode.toDataURL(`NEXORA:TICKET:${ticketCode}`, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 360,
    color: { dark: '#050706', light: '#FFFFFF' },
  });
}

/** Validate and verify a scanned ticket code. */
export async function verifyTicket(ticketCode: string) {
  const rows = await db
    .select({
      ticket: tickets,
      booking: bookings,
      event: events,
      seat: seats,
      section: stadiumSections,
      stadium: stadiums,
      user: users,
      home: homeTeams,
      away: awayTeams,
    })
    .from(tickets)
    .innerJoin(bookings, eq(tickets.bookingId, bookings.id))
    .innerJoin(events, eq(tickets.eventId, events.id))
    .innerJoin(seats, eq(tickets.seatId, seats.id))
    .innerJoin(stadiumSections, eq(seats.sectionId, stadiumSections.id))
    .innerJoin(stadiums, eq(events.stadiumId, stadiums.id))
    .innerJoin(users, eq(tickets.userId, users.id))
    .innerJoin(homeTeams, eq(events.homeTeamId, homeTeams.id))
    .innerJoin(awayTeams, eq(events.awayTeamId, awayTeams.id))
    .where(eq(tickets.ticketCode, ticketCode.trim().toUpperCase()))
    .limit(1);
  const r = rows[0];
  if (!r) return { valid: false as const, reason: 'Ticket not found.' };
  const valid = r.booking.status === 'confirmed' && r.event.status !== 'cancelled';
  return {
    valid,
    reason: valid ? 'Valid ticket' : 'This booking is no longer active.',
    ticketCode: r.ticket.ticketCode,
    holder: r.user.name,
    event: r.event.title,
    kickoffAt: r.event.kickoffAt.toISOString(),
    stadium: r.stadium.name,
    section: r.section.code,
    row: r.seat.rowLabel,
    seat: r.seat.seatNumber,
    category: r.section.category,
    bookingStatus: r.booking.status,
  };
}

export interface CreateBookingInput {
  eventId: number;
  seatIds: number[];
}

export async function createBooking(userId: number, input: CreateBookingInput): Promise<BookingDto> {
  await expireStaleBookings();

  const seatIds = [...new Set(input.seatIds)].sort((a, b) => a - b);
  if (seatIds.length === 0) throw new HttpError(400, 'Select at least one seat.');
  if (seatIds.length > MAX_SEATS_PER_BOOKING) {
    throw new HttpError(400, `You can reserve up to ${MAX_SEATS_PER_BOOKING} seats per booking.`);
  }

  let bookingId: number;
  try {
    bookingId = await db.transaction(async (tx) => {
      const [event] = await tx.select().from(events).where(eq(events.id, input.eventId)).limit(1);
      if (!event) throw new HttpError(404, 'Event not found.');
      if (event.status !== 'on_sale') throw new HttpError(409, 'Tickets for this event are not on sale.');
      if (event.kickoffAt.getTime() <= Date.now()) throw new HttpError(409, 'This event has already kicked off.');

      const seatRows = await tx
        .select({
          id: seats.id, status: seats.status, sectionId: seats.sectionId,
          sectionStadium: stadiumSections.stadiumId, basePrice: stadiumSections.priceCents,
        })
        .from(seats)
        .innerJoin(stadiumSections, eq(seats.sectionId, stadiumSections.id))
        .where(inArray(seats.id, seatIds));

      if (seatRows.length !== seatIds.length) throw new HttpError(400, 'Some selected seats do not exist.');
      if (seatRows.some((s) => s.sectionStadium !== event.stadiumId)) {
        throw new HttpError(400, 'Some selected seats are not in this event’s stadium.');
      }
      if (seatRows.some((s) => s.status !== 'active')) {
        throw new HttpError(409, 'One or more selected seats are not available. Please choose other seats.');
      }

      const existing = await tx
        .select({ seatId: bookingSeats.seatId })
        .from(bookingSeats)
        .where(and(eq(bookingSeats.eventId, event.id), inArray(bookingSeats.seatId, seatIds)));
      if (existing.length > 0) {
        throw new HttpError(409, 'One or more selected seats were just reserved by another fan. Please choose other seats.');
      }

      const priced = seatRows.map((s) => ({ seatId: s.id, priceCents: eventPrice(s.basePrice, event.priceFactor) }));
      const total = priced.reduce((sum, p) => sum + p.priceCents, 0);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + HOLD_MINUTES * 60_000);

      const [booking] = await tx
        .insert(bookings)
        .values({
          reference: randomCode(6, 'NXR-'), userId, eventId: event.id, status: 'pending', totalCents: total,
          currency: 'EUR', expiresAt, createdAt: now, updatedAt: now,
        })
        .returning({ id: bookings.id });

      await tx.insert(bookingSeats).values(
        priced.map((p) => ({ bookingId: booking.id, eventId: event.id, seatId: p.seatId, priceCents: p.priceCents, createdAt: now })),
      );
      await tx.insert(payments).values({
        bookingId: booking.id, userId, provider: isStripeEnabled() ? 'stripe' : 'demo', providerRef: null,
        amountCents: total, currency: 'EUR', status: 'pending', createdAt: now, updatedAt: now,
      });
      return booking.id;
    });
  } catch (err) {
    const code = (err as { code?: string; cause?: { code?: string } }).code ?? (err as { cause?: { code?: string } }).cause?.code;
    if (code === '23505') {
      throw new HttpError(409, 'One or more selected seats were just reserved by another fan. Please choose other seats.');
    }
    throw err;
  }

  const dto = await getBookingDto(bookingId);
  if (!dto) throw new HttpError(500, 'Booking could not be loaded.');
  return dto;
}

async function insertTicketsForBooking(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  booking: { id: number; eventId: number; userId: number },
): Promise<void> {
  const bsRows = await tx
    .select({ id: bookingSeats.id, seatId: bookingSeats.seatId })
    .from(bookingSeats)
    .where(eq(bookingSeats.bookingId, booking.id));
  if (bsRows.length === 0) return;
  await tx.insert(tickets).values(
    bsRows.map((bs) => ({
      ticketCode: randomCode(10, 'NXT-'),
      bookingId: booking.id,
      bookingSeatId: bs.id,
      eventId: booking.eventId,
      seatId: bs.seatId,
      userId: booking.userId,
    })),
  );
}

export type PayResult =
  | { status: 'confirmed'; booking: BookingDto }
  | { status: 'redirect'; checkoutUrl: string };

/** Complete a payment. Demo mode marks the payment `demo_paid`; Stripe mode creates/returns a Checkout URL. */
export async function payBooking(userId: number, bookingId: number, isAdmin = false): Promise<PayResult> {
  await expireStaleBookings();
  const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
  if (!booking) throw new HttpError(404, 'Booking not found.');
  if (booking.userId !== userId && !isAdmin) throw new HttpError(403, 'You cannot pay for this booking.');
  if (booking.status === 'confirmed') {
    return { status: 'confirmed', booking: (await getBookingDto(bookingId))! };
  }
  if (booking.status !== 'pending') throw new HttpError(409, `This booking is ${booking.status} and can no longer be paid.`);
  if (booking.expiresAt.getTime() <= Date.now()) {
    await expireStaleBookings();
    throw new HttpError(409, 'Your seat hold expired. Please choose your seats again.');
  }

  const [pay] = await db.select().from(payments).where(eq(payments.bookingId, bookingId)).orderBy(asc(payments.id));

  if (!isStripeEnabled()) {
    // Built-in demo checkout: no card is charged. Clearly labelled in the UI.
    const updated = await db.transaction(async (tx) => {
      const [b] = await tx.select().from(bookings).where(eq(bookings.id, bookingId)).for('update');
      if (!b) throw new HttpError(404, 'Booking not found.');
      if (b.status === 'confirmed') return false;
      if (b.status !== 'pending') throw new HttpError(409, `This booking is ${b.status}.`);
      if (b.expiresAt.getTime() <= Date.now()) throw new HttpError(409, 'Your seat hold expired. Please choose your seats again.');
      await tx
        .update(payments)
        .set({ provider: 'demo', status: 'demo_paid', updatedAt: new Date() })
        .where(and(eq(payments.bookingId, bookingId), eq(payments.status, 'pending')));
      await tx.update(bookings).set({ status: 'confirmed', updatedAt: new Date() }).where(eq(bookings.id, bookingId));
      await insertTicketsForBooking(tx, { id: b.id, eventId: b.eventId, userId: b.userId });
      return true;
    });
    void updated;
    return { status: 'confirmed', booking: (await getBookingDto(bookingId))! };
  }

  // Stripe Checkout (test or live mode depending on the configured key).
  const stripe = getStripe();
  if (pay?.providerRef) {
    try {
      const session = await stripe.checkout.sessions.retrieve(pay.providerRef);
      if (session.payment_status === 'paid') {
        await confirmStripePayment(bookingId, pay.providerRef);
        return { status: 'confirmed', booking: (await getBookingDto(bookingId))! };
      }
      if (session.status === 'open' && session.url) return { status: 'redirect', checkoutUrl: session.url };
    } catch {
      // Session no longer exists — create a new one below.
    }
  }

  const event = await getEventCard(booking.eventId);
  const [user] = await db.select().from(users).where(eq(users.id, booking.userId)).limit(1);
  const count = await db.select({ id: bookingSeats.id }).from(bookingSeats).where(eq(bookingSeats.bookingId, bookingId));
  // Stripe requires expires_at to be at least 30 minutes in the future. Extend the seat hold
  // to match the Checkout session so a late payment can never land on released seats.
  const nowSec = Math.floor(Date.now() / 1000);
  const sessionExpiresAt = Math.max(Math.floor(booking.expiresAt.getTime() / 1000), nowSec + 31 * 60);
  await db
    .update(bookings)
    .set({ expiresAt: new Date((sessionExpiresAt + 30) * 1000), updatedAt: new Date() })
    .where(eq(bookings.id, bookingId));
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    expires_at: sessionExpiresAt,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: booking.currency.toLowerCase(),
          unit_amount: booking.totalCents,
          product_data: {
            name: `NEXORA · ${event.title}`,
            description: `${count.length} ticket${count.length === 1 ? '' : 's'} · ${event.stadium.name} · ${event.kickoffAt.slice(0, 10)}`,
          },
        },
      },
    ],
    customer_email: user?.email,
    success_url: `${appUrl()}/checkout/${bookingId}?paid=1`,
    cancel_url: `${appUrl()}/checkout/${bookingId}?cancelled=1`,
    metadata: { bookingId: String(bookingId), reference: booking.reference },
  });
  await db
    .update(payments)
    .set({ provider: 'stripe', providerRef: session.id, updatedAt: new Date() })
    .where(and(eq(payments.bookingId, bookingId), eq(payments.status, 'pending')));
  if (!session.url) throw new HttpError(502, 'Stripe did not return a checkout URL.');
  return { status: 'redirect', checkoutUrl: session.url };
}

/** Called by the Stripe webhook or the return-page sync: marks a Stripe booking as paid exactly once. */
export async function confirmStripePayment(bookingId: number, providerRef: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, bookingId)).for('update');
    if (!b) throw new HttpError(404, 'Booking not found.');
    if (b.status === 'confirmed') return false;
    if (b.status !== 'pending') throw new HttpError(409, `Booking is ${b.status}.`);
    await tx
      .update(payments)
      .set({ provider: 'stripe', providerRef, status: 'paid', updatedAt: new Date() })
      .where(eq(payments.bookingId, bookingId));
    await tx.update(bookings).set({ status: 'confirmed', updatedAt: new Date() }).where(eq(bookings.id, bookingId));
    await insertTicketsForBooking(tx, { id: b.id, eventId: b.eventId, userId: b.userId });
    return true;
  });
}

export async function cancelBooking(userId: number, bookingId: number, isAdmin = false): Promise<BookingDto> {
  await db.transaction(async (tx) => {
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, bookingId)).for('update');
    if (!b) throw new HttpError(404, 'Booking not found.');
    if (b.userId !== userId && !isAdmin) throw new HttpError(403, 'You cannot cancel this booking.');
    if (b.status !== 'pending' && b.status !== 'confirmed') throw new HttpError(409, `This booking is already ${b.status}.`);
    if (!isAdmin && b.status === 'confirmed') {
      throw new HttpError(409, 'Paid bookings cannot be cancelled online. Contact NEXORA support for a refund.');
    }
    if (!isAdmin) {
      const [ev] = await tx.select({ kickoffAt: events.kickoffAt }).from(events).where(eq(events.id, b.eventId)).limit(1);
      if (ev && ev.kickoffAt.getTime() <= Date.now()) throw new HttpError(409, 'This event has already started.');
    }
    const now = new Date();
    // Removing the seat locks releases them for other fans and cascades to tickets.
    await tx.delete(bookingSeats).where(eq(bookingSeats.bookingId, bookingId));
    await tx
      .update(payments)
      .set({ status: 'refunded', updatedAt: now })
      .where(and(eq(payments.bookingId, bookingId), inArray(payments.status, ['demo_paid', 'paid', 'pending'])));
    await tx.update(bookings).set({ status: 'cancelled', updatedAt: now }).where(eq(bookings.id, bookingId));
  });
  return (await getBookingDto(bookingId))!;
}

/** Remove a user's other sessions (used after password changes). */
export async function revokeOtherSessions(userId: number, currentHash: string | undefined) {
  const { sessions } = await import('../db/schema.js');
  await db.delete(sessions).where(currentHash ? and(eq(sessions.userId, userId), ne(sessions.tokenHash, currentHash)) : eq(sessions.userId, userId));
}

/** True when a pending hold has expired (used by UI). */
export function holdSecondsLeft(expiresAt: string): number {
  return Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
}

export { MAX_SEATS_PER_BOOKING, HOLD_MINUTES };
