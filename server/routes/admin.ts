import { Router } from 'express';
import { and, asc, desc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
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
import { STADIUM_LAYOUTS, eventPrice, generateStadiumLayout } from '../../shared/layout.js';
import { slugify } from '../../shared/format.js';
import { attachUser, requireAdmin } from '../lib/auth.js';
import { asInt, HttpError } from '../lib/util.js';
import { validate } from '../lib/validate.js';
import { cancelBooking, getBookingDto } from '../services/bookings.js';
import { getStadiumCards, listEventCards } from '../services/events.js';

export const adminRouter = Router();
adminRouter.use(attachUser, requireAdmin);

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex color like #C8FF3D.');
const idSchema = z.coerce.number().int().positive();

// ── Dashboard stats ───────────────────────────────────────────────
adminRouter.get('/stats', async (_req, res) => {
  const [paymentRows, bookingRows, eventCards, userCount, ticketCount, seatSold] = await Promise.all([
    db.select().from(payments).orderBy(desc(payments.createdAt)),
    db.select().from(bookings).orderBy(desc(bookings.createdAt)),
    listEventCards({ includePast: true }),
    db.select({ count: sql<number>`count(*)::int` }).from(users),
    db.select({ count: sql<number>`count(*)::int` }).from(tickets),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(bookingSeats)
      .innerJoin(bookings, eq(bookingSeats.bookingId, bookings.id))
      .where(eq(bookings.status, 'confirmed')),
  ]);

  const bookingEvent = new Map(bookingRows.map((b) => [b.id, b.eventId]));
  const paidStatuses = new Set(['paid', 'demo_paid']);
  const revenueCents = paymentRows.filter((p) => paidStatuses.has(p.status)).reduce((sum, p) => sum + p.amountCents, 0);
  const revenueByEvent = new Map<number, number>();
  for (const p of paymentRows) {
    if (!paidStatuses.has(p.status)) continue;
    const evId = bookingEvent.get(p.bookingId);
    if (evId) revenueByEvent.set(evId, (revenueByEvent.get(evId) ?? 0) + p.amountCents);
  }

  const recentRows = await db
    .select({
      id: bookings.id, reference: bookings.reference, status: bookings.status, totalCents: bookings.totalCents,
      createdAt: bookings.createdAt, userName: users.name, userEmail: users.email,
      eventTitle: events.title, eventId: events.id,
    })
    .from(bookings)
    .innerJoin(users, eq(bookings.userId, users.id))
    .innerJoin(events, eq(bookings.eventId, events.id))
    .orderBy(desc(bookings.createdAt))
    .limit(8);

  const upcoming = eventCards.filter((e) => new Date(e.kickoffAt).getTime() > Date.now());
  const capacity = upcoming.reduce((sum, e) => sum + e.capacity, 0);
  const sold = upcoming.reduce((sum, e) => sum + e.sold, 0);

  res.json({
    stats: {
      revenueCents,
      bookings: bookingRows.length,
      confirmedBookings: bookingRows.filter((b) => b.status === 'confirmed').length,
      pendingBookings: bookingRows.filter((b) => b.status === 'pending').length,
      cancelledBookings: bookingRows.filter((b) => b.status === 'cancelled').length,
      ticketsSold: Number(seatSold[0]?.count ?? 0),
      tickets: Number(ticketCount[0]?.count ?? 0),
      users: Number(userCount[0]?.count ?? 0),
      events: eventCards.length,
      upcomingEvents: upcoming.length,
      occupancy: capacity ? Math.round((sold / capacity) * 1000) / 10 : 0,
      demoPayments: paymentRows.filter((p) => p.provider === 'demo').length,
      stripePayments: paymentRows.filter((p) => p.provider === 'stripe').length,
    },
    salesByEvent: upcoming.slice(0, 8).map((e) => ({
      id: e.id, title: e.title, kickoffAt: e.kickoffAt, capacity: e.capacity, sold: e.sold,
      revenueCents: revenueByEvent.get(e.id) ?? 0,
    })),
    recentBookings: recentRows.map((r) => ({
      ...r, createdAt: r.createdAt.toISOString(),
    })),
  });
});

// ── Teams ─────────────────────────────────────────────────────────
adminRouter.get('/teams', async (_req, res) => {
  res.json({ teams: await db.select().from(teams).orderBy(asc(teams.name)) });
});

const teamSchema = z.object({
  name: z.string().trim().min(2, 'Enter a team name.').max(60),
  shortName: z.string().trim().toUpperCase().min(2, 'Use 2–4 letters.').max(4, 'Use 2–4 letters.'),
  city: z.string().trim().max(60).default(''),
  primaryColor: hexColor,
  secondaryColor: hexColor,
});

adminRouter.post('/teams', async (req, res) => {
  const data = validate(teamSchema, req.body);
  const [created] = await db.insert(teams).values(data).returning();
  res.status(201).json({ team: created });
});

adminRouter.patch('/teams/:id', async (req, res) => {
  const id = asInt(req.params.id, NaN);
  if (!Number.isFinite(id)) throw new HttpError(400, 'Invalid team id.');
  const data = validate(teamSchema, req.body);
  const [updated] = await db.update(teams).set(data).where(eq(teams.id, id)).returning();
  if (!updated) throw new HttpError(404, 'Team not found.');
  res.json({ team: updated });
});

adminRouter.delete('/teams/:id', async (req, res) => {
  const id = asInt(req.params.id, NaN);
  if (!Number.isFinite(id)) throw new HttpError(400, 'Invalid team id.');
  const [used] = await db
    .select({ id: events.id })
    .from(events)
    .where(or(eq(events.homeTeamId, id), eq(events.awayTeamId, id)))
    .limit(1);
  if (used) throw new HttpError(409, 'This team is used by an event. Remove or reassign the event first.');
  const [deleted] = await db.delete(teams).where(eq(teams.id, id)).returning({ id: teams.id });
  if (!deleted) throw new HttpError(404, 'Team not found.');
  res.json({ ok: true });
});

// ── Competitions ──────────────────────────────────────────────────
adminRouter.get('/competitions', async (_req, res) => {
  res.json({ competitions: await db.select().from(competitions).orderBy(asc(competitions.name)) });
});

const competitionSchema = z.object({
  name: z.string().trim().min(2, 'Enter a competition name.').max(80),
  shortName: z.string().trim().toUpperCase().min(2, 'Use 2–10 characters.').max(10, 'Use 2–10 characters.'),
  country: z.string().trim().max(60).default(''),
  color: hexColor,
});

adminRouter.post('/competitions', async (req, res) => {
  const data = validate(competitionSchema, req.body);
  const [created] = await db.insert(competitions).values(data).returning();
  res.status(201).json({ competition: created });
});

adminRouter.patch('/competitions/:id', async (req, res) => {
  const id = asInt(req.params.id, NaN);
  if (!Number.isFinite(id)) throw new HttpError(400, 'Invalid competition id.');
  const data = validate(competitionSchema, req.body);
  const [updated] = await db.update(competitions).set(data).where(eq(competitions.id, id)).returning();
  if (!updated) throw new HttpError(404, 'Competition not found.');
  res.json({ competition: updated });
});

adminRouter.delete('/competitions/:id', async (req, res) => {
  const id = asInt(req.params.id, NaN);
  if (!Number.isFinite(id)) throw new HttpError(400, 'Invalid competition id.');
  const [used] = await db.select({ id: events.id }).from(events).where(eq(events.competitionId, id)).limit(1);
  if (used) throw new HttpError(409, 'This competition is used by an event. Remove or reassign the event first.');
  const [deleted] = await db.delete(competitions).where(eq(competitions.id, id)).returning({ id: competitions.id });
  if (!deleted) throw new HttpError(404, 'Competition not found.');
  res.json({ ok: true });
});

// ── Events ────────────────────────────────────────────────────────
adminRouter.get('/events', async (_req, res) => {
  const cards = await listEventCards({ includePast: true });
  const raw = await db.select({ id: events.id, description: events.description }).from(events);
  const desc = new Map(raw.map((r) => [r.id, r.description]));
  res.json({ events: cards.map((c) => ({ ...c, description: desc.get(c.id) ?? '' })) });
});

const eventSchema = z.object({
  title: z.string().trim().min(3, 'Enter a match title.').max(120),
  slug: z.string().trim().max(90).optional().default(''),
  sport: z.string().trim().min(2).max(40).default('Football'),
  competitionId: idSchema,
  homeTeamId: idSchema,
  awayTeamId: idSchema,
  stadiumId: idSchema,
  kickoffAt: z.string().min(1, 'Choose a date and time.').refine((v) => !Number.isNaN(new Date(v).getTime()), 'Enter a valid date and time.'),
  status: z.enum(['on_sale', 'sold_out', 'completed', 'cancelled']).default('on_sale'),
  priceFactor: z.coerce.number().int().min(25, 'Minimum 25%.').max(1000, 'Maximum 1000%.'),
  featured: z.boolean().default(false),
  description: z.string().trim().max(3000).default(''),
});

async function validateEventRefs(data: z.infer<typeof eventSchema>) {
  if (data.homeTeamId === data.awayTeamId) throw new HttpError(400, 'Home and away teams must be different.', { awayTeamId: 'Choose a different team.' });
  const [home, away, comp, stadium] = await Promise.all([
    db.select({ id: teams.id }).from(teams).where(eq(teams.id, data.homeTeamId)).limit(1),
    db.select({ id: teams.id }).from(teams).where(eq(teams.id, data.awayTeamId)).limit(1),
    db.select({ id: competitions.id }).from(competitions).where(eq(competitions.id, data.competitionId)).limit(1),
    db.select({ id: stadiums.id }).from(stadiums).where(eq(stadiums.id, data.stadiumId)).limit(1),
  ]);
  if (!home[0]) throw new HttpError(400, 'Home team not found.', { homeTeamId: 'Choose a team.' });
  if (!away[0]) throw new HttpError(400, 'Away team not found.', { awayTeamId: 'Choose a team.' });
  if (!comp[0]) throw new HttpError(400, 'Competition not found.', { competitionId: 'Choose a competition.' });
  if (!stadium[0]) throw new HttpError(400, 'Stadium not found.', { stadiumId: 'Choose a stadium.' });
}

adminRouter.post('/events', async (req, res) => {
  const data = validate(eventSchema, req.body);
  await validateEventRefs(data);
  const slug = slugify(data.slug || data.title);
  if (!slug) throw new HttpError(400, 'Enter a valid slug.', { slug: 'Enter a valid slug.' });
  const [dupe] = await db.select({ id: events.id }).from(events).where(eq(events.slug, slug)).limit(1);
  if (dupe) throw new HttpError(409, 'An event with this slug already exists.', { slug: 'Slug already in use.' });
  const [created] = await db
    .insert(events)
    .values({
      title: data.title, slug, sport: data.sport, competitionId: data.competitionId, homeTeamId: data.homeTeamId,
      awayTeamId: data.awayTeamId, stadiumId: data.stadiumId, kickoffAt: new Date(data.kickoffAt), status: data.status,
      priceFactor: data.priceFactor, featured: data.featured, description: data.description,
    })
    .returning();
  res.status(201).json({ event: created });
});

adminRouter.patch('/events/:id', async (req, res) => {
  const id = asInt(req.params.id, NaN);
  if (!Number.isFinite(id)) throw new HttpError(400, 'Invalid event id.');
  const data = validate(eventSchema, req.body);
  await validateEventRefs(data);
  const [current] = await db.select().from(events).where(eq(events.id, id)).limit(1);
  if (!current) throw new HttpError(404, 'Event not found.');
  const slug = data.slug ? slugify(data.slug) : current.slug;
  if (!slug) throw new HttpError(400, 'Enter a valid slug.', { slug: 'Enter a valid slug.' });
  const [dupe] = await db.select({ id: events.id }).from(events).where(and(eq(events.slug, slug), ne(events.id, id))).limit(1);
  if (dupe) throw new HttpError(409, 'An event with this slug already exists.', { slug: 'Slug already in use.' });
  const [updated] = await db
    .update(events)
    .set({
      title: data.title, slug, sport: data.sport, competitionId: data.competitionId, homeTeamId: data.homeTeamId,
      awayTeamId: data.awayTeamId, stadiumId: data.stadiumId, kickoffAt: new Date(data.kickoffAt), status: data.status,
      priceFactor: data.priceFactor, featured: data.featured, description: data.description,
    })
    .where(eq(events.id, id))
    .returning();
  res.json({ event: updated });
});

adminRouter.delete('/events/:id', async (req, res) => {
  const id = asInt(req.params.id, NaN);
  if (!Number.isFinite(id)) throw new HttpError(400, 'Invalid event id.');
  const [used] = await db.select({ id: bookings.id }).from(bookings).where(eq(bookings.eventId, id)).limit(1);
  if (used) throw new HttpError(409, 'This event has bookings attached. Set its status to Cancelled instead of deleting it.');
  const [deleted] = await db.delete(events).where(eq(events.id, id)).returning({ id: events.id });
  if (!deleted) throw new HttpError(404, 'Event not found.');
  res.json({ ok: true });
});

// ── Stadiums & seating ────────────────────────────────────────────
adminRouter.get('/stadiums', async (_req, res) => {
  res.json({ stadiums: await getStadiumCards() });
});

const stadiumSchema = z.object({
  name: z.string().trim().min(2, 'Enter a stadium name.').max(80),
  slug: z.string().trim().max(90).optional().default(''),
  city: z.string().trim().min(2, 'Enter a city.').max(60),
  country: z.string().trim().min(2, 'Enter a country.').max(60),
  description: z.string().trim().max(1500).default(''),
  image: z.string().trim().max(300).optional().default(''),
  accent: hexColor.default('#C8FF3D'),
  template: z.enum(['flagship', 'compact', 'intimate']).optional(),
});

function templateConfig(template: 'flagship' | 'compact' | 'intimate') {
  const key = template === 'flagship' ? 'nexora-arena' : template === 'compact' ? 'lumen-park' : 'estadio-prisma';
  return JSON.parse(JSON.stringify(STADIUM_LAYOUTS[key]));
}

async function createStadiumWithSeating(input: z.infer<typeof stadiumSchema>, slug: string) {
  const config = templateConfig(input.template ?? 'compact');
  const layout = generateStadiumLayout(config);
  return db.transaction(async (tx) => {
    const [st] = await tx
      .insert(stadiums)
      .values({
        slug, name: input.name, city: input.city, country: input.country, capacity: layout.seatCount,
        description: input.description, image: input.image || '/images/stadium-arena.jpg', accent: input.accent, layout: config,
      })
      .returning();
    const insertedSections = await tx
      .insert(stadiumSections)
      .values(
        layout.sections.map((sec, idx) => ({
          stadiumId: st.id, code: sec.code, tier: sec.tier, category: sec.category, priceCents: sec.priceCents,
          centerX: sec.center[0], centerY: sec.center[1], centerZ: sec.center[2], sortOrder: idx,
        })),
      )
      .returning({ id: stadiumSections.id });

    for (let startSec = 0; startSec < layout.sections.length; startSec += 8) {
      const rows: (typeof seats.$inferInsert)[] = [];
      for (let i = startSec; i < Math.min(startSec + 8, layout.sections.length); i++) {
        const sec = layout.sections[i];
        for (const seat of sec.seats) {
          rows.push({
            sectionId: insertedSections[i].id, rowLabel: seat.row, seatNumber: seat.number,
            x: seat.x, y: seat.y, z: seat.z, rotation: seat.rot, status: 'active',
          });
        }
      }
      for (let off = 0; off < rows.length; off += 900) {
        await tx.insert(seats).values(rows.slice(off, off + 900));
      }
    }
    return st;
  });
}

adminRouter.post('/stadiums', async (req, res) => {
  const data = validate(stadiumSchema, req.body);
  const slug = slugify(data.slug || data.name);
  if (!slug) throw new HttpError(400, 'Enter a valid slug.', { slug: 'Enter a valid slug.' });
  const [dupe] = await db.select({ id: stadiums.id }).from(stadiums).where(eq(stadiums.slug, slug)).limit(1);
  if (dupe) throw new HttpError(409, 'A stadium with this slug already exists.', { slug: 'Slug already in use.' });
  const created = await createStadiumWithSeating(data, slug);
  res.status(201).json({ stadium: created });
});

adminRouter.patch('/stadiums/:id', async (req, res) => {
  const id = asInt(req.params.id, NaN);
  if (!Number.isFinite(id)) throw new HttpError(400, 'Invalid stadium id.');
  const data = validate(stadiumSchema, req.body);
  const [current] = await db.select().from(stadiums).where(eq(stadiums.id, id)).limit(1);
  if (!current) throw new HttpError(404, 'Stadium not found.');
  const slug = data.slug ? slugify(data.slug) : current.slug;
  if (!slug) throw new HttpError(400, 'Enter a valid slug.', { slug: 'Enter a valid slug.' });
  const [dupe] = await db.select({ id: stadiums.id }).from(stadiums).where(and(eq(stadiums.slug, slug), ne(stadiums.id, id))).limit(1);
  if (dupe) throw new HttpError(409, 'A stadium with this slug already exists.', { slug: 'Slug already in use.' });
  const [updated] = await db
    .update(stadiums)
    .set({
      name: data.name, slug, city: data.city, country: data.country, description: data.description,
      image: data.image || current.image, accent: data.accent,
    })
    .where(eq(stadiums.id, id))
    .returning();
  res.json({ stadium: updated });
});

adminRouter.delete('/stadiums/:id', async (req, res) => {
  const id = asInt(req.params.id, NaN);
  if (!Number.isFinite(id)) throw new HttpError(400, 'Invalid stadium id.');
  const [used] = await db.select({ id: events.id }).from(events).where(eq(events.stadiumId, id)).limit(1);
  if (used) throw new HttpError(409, 'This stadium is used by an event and cannot be deleted.');
  const [deleted] = await db.delete(stadiums).where(eq(stadiums.id, id)).returning({ id: stadiums.id });
  if (!deleted) throw new HttpError(404, 'Stadium not found.');
  res.json({ ok: true });
});

adminRouter.get('/stadiums/:id/sections', async (req, res) => {
  const stadiumId = asInt(req.params.id, NaN);
  if (!Number.isFinite(stadiumId)) throw new HttpError(400, 'Invalid stadium id.');
  const eventId = req.query.eventId ? asInt(req.query.eventId, 0) : 0;
  const [st] = await db.select().from(stadiums).where(eq(stadiums.id, stadiumId)).limit(1);
  if (!st) throw new HttpError(404, 'Stadium not found.');

  let factor = 100;
  if (eventId) {
    const [ev] = await db.select({ stadiumId: events.stadiumId, priceFactor: events.priceFactor }).from(events).where(eq(events.id, eventId)).limit(1);
    if (!ev || ev.stadiumId !== stadiumId) throw new HttpError(400, 'This event is not held at the selected stadium.');
    factor = ev.priceFactor;
  }

  const rows = await db
    .select({
      id: stadiumSections.id,
      code: stadiumSections.code,
      tier: stadiumSections.tier,
      category: stadiumSections.category,
      priceCents: stadiumSections.priceCents,
      sortOrder: stadiumSections.sortOrder,
      total: sql<number>`(count(${seats.id}))::int`,
      blocked: sql<number>`(count(${seats.id}) filter (where ${seats.status} = 'blocked'))::int`,
      sold: eventId
        ? sql<number>`(count(${bookingSeats.id}) filter (where ${bookingSeats.id} is not null))::int`
        : sql<number>`0::int`,
    })
    .from(stadiumSections)
    .leftJoin(seats, eq(seats.sectionId, stadiumSections.id))
    .leftJoin(bookingSeats, eventId ? and(eq(bookingSeats.seatId, seats.id), eq(bookingSeats.eventId, eventId)) : sql`false`)
    .where(eq(stadiumSections.stadiumId, stadiumId))
    .groupBy(stadiumSections.id)
    .orderBy(asc(stadiumSections.sortOrder));

  res.json({
    sections: rows.map((r) => ({
      ...r, effectivePriceCents: eventPrice(r.priceCents, factor),
      available: Math.max(0, Number(r.total) - Number(r.blocked) - Number(r.sold)),
    })),
  });
});

adminRouter.patch('/sections/:id', async (req, res) => {
  const id = asInt(req.params.id, NaN);
  if (!Number.isFinite(id)) throw new HttpError(400, 'Invalid section id.');
  const schema = z.object({
    category: z.enum(['standard', 'premium', 'vip']),
    priceCents: z.coerce.number().int().min(0, 'Price cannot be negative.').max(500000, 'Price is too high.'),
  });
  const data = validate(schema, req.body);
  const [updated] = await db
    .update(stadiumSections)
    .set({ category: data.category, priceCents: data.priceCents })
    .where(eq(stadiumSections.id, id))
    .returning();
  if (!updated) throw new HttpError(404, 'Section not found.');
  res.json({ section: updated });
});

adminRouter.get('/sections/:id/seats', async (req, res) => {
  const sectionId = asInt(req.params.id, NaN);
  if (!Number.isFinite(sectionId)) throw new HttpError(400, 'Invalid section id.');
  const [section] = await db.select().from(stadiumSections).where(eq(stadiumSections.id, sectionId)).limit(1);
  if (!section) throw new HttpError(404, 'Section not found.');
  const eventId = req.query.eventId ? asInt(req.query.eventId, 0) : 0;

  const rows = await db
    .select({
      id: seats.id, row: seats.rowLabel, number: seats.seatNumber, status: seats.status,
      takenId: bookingSeats.id,
    })
    .from(seats)
    .leftJoin(bookingSeats, eventId ? and(eq(bookingSeats.seatId, seats.id), eq(bookingSeats.eventId, eventId)) : sql`false`)
    .where(eq(seats.sectionId, sectionId))
    .orderBy(asc(seats.rowLabel), asc(seats.seatNumber));

  res.json({
    section: { id: section.id, code: section.code, tier: section.tier, category: section.category, priceCents: section.priceCents },
    eventId: eventId || null,
    seats: rows.map((r) => ({ ...r, state: r.takenId ? 1 : r.status === 'blocked' ? 2 : 0 })),
  });
});

adminRouter.patch('/seats/:id', async (req, res) => {
  const id = asInt(req.params.id, NaN);
  if (!Number.isFinite(id)) throw new HttpError(400, 'Invalid seat id.');
  const data = validate(z.object({ status: z.enum(['active', 'blocked']) }), req.body);
  const [seat] = await db.select().from(seats).where(eq(seats.id, id)).limit(1);
  if (!seat) throw new HttpError(404, 'Seat not found.');
  if (data.status === 'blocked') {
    const [held] = await db.select({ id: bookingSeats.id }).from(bookingSeats).where(eq(bookingSeats.seatId, id)).limit(1);
    if (held) throw new HttpError(409, 'This seat is reserved or sold for an event. Cancel those bookings before blocking it.');
  }
  const [updated] = await db.update(seats).set({ status: data.status }).where(eq(seats.id, id)).returning();
  res.json({ seat: updated });
});

// ── Bookings, users, transactions ─────────────────────────────────
adminRouter.get('/bookings', async (req, res) => {
  const q = String(req.query.q ?? '').trim().toLowerCase();
  const status = String(req.query.status ?? '');
  const rows = await db
    .select({
      id: bookings.id, reference: bookings.reference, status: bookings.status, totalCents: bookings.totalCents,
      createdAt: bookings.createdAt, expiresAt: bookings.expiresAt, userId: bookings.userId,
      userName: users.name, userEmail: users.email, eventId: events.id, eventTitle: events.title,
      kickoffAt: events.kickoffAt,
      seatCount: sql<number>`(select count(*)::int from ${bookingSeats} where ${bookingSeats.bookingId} = ${bookings.id})`,
      paymentProvider: payments.provider, paymentStatus: payments.status,
    })
    .from(bookings)
    .innerJoin(users, eq(bookings.userId, users.id))
    .innerJoin(events, eq(bookings.eventId, events.id))
    .leftJoin(payments, eq(payments.bookingId, bookings.id))
    .orderBy(desc(bookings.createdAt))
    .limit(300);

  const list = rows
    .filter((r) => (!status || r.status === status) && (!q || `${r.reference} ${r.userName} ${r.userEmail} ${r.eventTitle}`.toLowerCase().includes(q)))
    .map((r) => ({ ...r, createdAt: r.createdAt.toISOString(), kickoffAt: r.kickoffAt.toISOString(), expiresAt: r.expiresAt.toISOString() }));
  res.json({ bookings: list });
});

adminRouter.get('/bookings/:id', async (req, res) => {
  const id = asInt(req.params.id, NaN);
  if (!Number.isFinite(id)) throw new HttpError(400, 'Invalid booking id.');
  const booking = await getBookingDto(id);
  if (!booking) throw new HttpError(404, 'Booking not found.');
  res.json({ booking });
});

adminRouter.patch('/bookings/:id', async (req, res) => {
  const id = asInt(req.params.id, NaN);
  if (!Number.isFinite(id)) throw new HttpError(400, 'Invalid booking id.');
  const data = validate(z.object({ status: z.literal('cancelled') }), req.body);
  void data;
  const booking = await cancelBooking(req.user!.id, id, true);
  res.json({ booking });
});

adminRouter.get('/users', async (_req, res) => {
  const [userRows, bookingRows] = await Promise.all([
    db.select().from(users).orderBy(desc(users.createdAt)),
    db.select({ userId: bookings.userId, status: bookings.status, totalCents: bookings.totalCents }).from(bookings),
  ]);
  res.json({
    users: userRows.map((u) => {
      const mine = bookingRows.filter((b) => b.userId === u.id);
      return {
        id: u.id, name: u.name, email: u.email, role: u.role, phone: u.phone, createdAt: u.createdAt.toISOString(),
        bookingCount: mine.length,
        confirmedCount: mine.filter((b) => b.status === 'confirmed').length,
        spendCents: mine.filter((b) => b.status === 'confirmed').reduce((sum, b) => sum + b.totalCents, 0),
      };
    }),
  });
});

adminRouter.patch('/users/:id', async (req, res) => {
  const id = asInt(req.params.id, NaN);
  if (!Number.isFinite(id)) throw new HttpError(400, 'Invalid user id.');
  const data = validate(z.object({ role: z.enum(['user', 'admin']) }), req.body);
  if (id === req.user!.id) throw new HttpError(400, 'You cannot change your own role.');
  const [updated] = await db.update(users).set({ role: data.role }).where(eq(users.id, id)).returning();
  if (!updated) throw new HttpError(404, 'User not found.');
  res.json({ ok: true, user: { id: updated.id, role: updated.role } });
});

adminRouter.get('/transactions', async (_req, res) => {
  const rows = await db
    .select({
      id: payments.id, bookingId: payments.bookingId, amountCents: payments.amountCents, currency: payments.currency,
      provider: payments.provider, status: payments.status, providerRef: payments.providerRef,
      createdAt: payments.createdAt, userName: users.name, userEmail: users.email,
      reference: bookings.reference, eventTitle: events.title,
    })
    .from(payments)
    .innerJoin(users, eq(payments.userId, users.id))
    .innerJoin(bookings, eq(payments.bookingId, bookings.id))
    .innerJoin(events, eq(bookings.eventId, events.id))
    .orderBy(desc(payments.createdAt))
    .limit(300);
  res.json({ transactions: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })) });
});
