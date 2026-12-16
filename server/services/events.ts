import { and, asc, eq, gt, inArray, lt, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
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
} from '../db/schema.js';
import { eventPrice } from '../../shared/layout.js';
import type {
  CompetitionDto,
  EventCardDto,
  EventDetailDto,
  EventStatus,
  SeatCategory,
  SeatTuple,
  SectionSummaryDto,
  StadiumDto,
  StadiumLayoutDto,
  TeamDto,
  TierKey,
} from '../../shared/types.js';
import { HttpError } from '../lib/util.js';

const homeTeams = alias(teams, 'home_team');
const awayTeams = alias(teams, 'away_team');

type EventRow = {
  event: typeof events.$inferSelect;
  competition: typeof competitions.$inferSelect;
  home: typeof teams.$inferSelect;
  away: typeof teams.$inferSelect;
  stadium: typeof stadiums.$inferSelect;
};

interface EventStats {
  sold: Map<number, number>;
  blocked: Map<number, number>;
  minPrice: Map<number, number>;
  maxPrice: Map<number, number>;
}

export interface EventFilters {
  competitionId?: number;
  stadiumId?: number;
  sport?: string;
  q?: string;
  featured?: boolean;
  from?: Date;
  to?: Date;
  includePast?: boolean;
  limit?: number;
}

async function getEventStats(): Promise<EventStats> {
  const [soldRows, blockedRows, priceRows] = await Promise.all([
    db
      .select({ eventId: bookingSeats.eventId, count: sql<number>`count(*)::int` })
      .from(bookingSeats)
      .groupBy(bookingSeats.eventId),
    db
      .select({ stadiumId: stadiumSections.stadiumId, count: sql<number>`count(*)::int` })
      .from(seats)
      .innerJoin(stadiumSections, eq(seats.sectionId, stadiumSections.id))
      .where(eq(seats.status, 'blocked'))
      .groupBy(stadiumSections.stadiumId),
    db
      .select({
        stadiumId: stadiumSections.stadiumId,
        minPrice: sql<number>`min(${stadiumSections.priceCents})::int`,
        maxPrice: sql<number>`max(${stadiumSections.priceCents})::int`,
      })
      .from(stadiumSections)
      .groupBy(stadiumSections.stadiumId),
  ]);
  return {
    sold: new Map(soldRows.map((r) => [r.eventId, Number(r.count)])),
    blocked: new Map(blockedRows.map((r) => [r.stadiumId, Number(r.count)])),
    minPrice: new Map(priceRows.map((r) => [r.stadiumId, Number(r.minPrice)])),
    maxPrice: new Map(priceRows.map((r) => [r.stadiumId, Number(r.maxPrice)])),
  };
}

function mapTeam(t: typeof teams.$inferSelect): TeamDto {
  return {
    id: t.id, name: t.name, shortName: t.shortName, city: t.city,
    primaryColor: t.primaryColor, secondaryColor: t.secondaryColor,
  };
}

function mapCompetition(c: typeof competitions.$inferSelect): CompetitionDto {
  return { id: c.id, name: c.name, shortName: c.shortName, country: c.country, color: c.color };
}

function mapStadium(s: typeof stadiums.$inferSelect, eventCount = 0, nextEvent: EventCardDto | null = null): StadiumDto {
  return {
    id: s.id, slug: s.slug, name: s.name, city: s.city, country: s.country, capacity: s.capacity,
    description: s.description, image: s.image, accent: s.accent, eventCount, nextEvent,
  };
}

function mapEvent(row: EventRow, stats: EventStats): EventCardDto {
  const sold = stats.sold.get(row.event.id) ?? 0;
  const blocked = stats.blocked.get(row.stadium.id) ?? 0;
  const capacity = row.stadium.capacity;
  const available = Math.max(0, capacity - blocked - sold);
  const minBase = stats.minPrice.get(row.stadium.id) ?? 0;
  const maxBase = stats.maxPrice.get(row.stadium.id) ?? 0;
  let status = row.event.status as EventStatus;
  if (status === 'on_sale' && available === 0) status = 'sold_out';
  return {
    id: row.event.id,
    slug: row.event.slug,
    title: row.event.title,
    sport: row.event.sport,
    status,
    kickoffAt: row.event.kickoffAt.toISOString(),
    featured: row.event.featured,
    priceFactor: row.event.priceFactor,
    priceFromCents: eventPrice(minBase, row.event.priceFactor),
    priceToCents: eventPrice(maxBase, row.event.priceFactor),
    capacity,
    sold,
    available,
    competition: mapCompetition(row.competition),
    homeTeam: mapTeam(row.home),
    awayTeam: mapTeam(row.away),
    stadium: mapStadium(row.stadium),
  };
}

export async function listEventCards(filters: EventFilters = {}): Promise<EventCardDto[]> {
  const conditions = [];
  if (!filters.includePast) conditions.push(gt(events.kickoffAt, new Date()));
  if (filters.competitionId) conditions.push(eq(events.competitionId, filters.competitionId));
  if (filters.stadiumId) conditions.push(eq(events.stadiumId, filters.stadiumId));
  if (filters.sport) conditions.push(eq(events.sport, filters.sport));
  if (filters.featured) conditions.push(eq(events.featured, true));
  if (filters.from) conditions.push(gt(events.kickoffAt, filters.from));
  if (filters.to) conditions.push(lt(events.kickoffAt, filters.to));

  const rows = await db
    .select({ event: events, competition: competitions, home: homeTeams, away: awayTeams, stadium: stadiums })
    .from(events)
    .innerJoin(competitions, eq(events.competitionId, competitions.id))
    .innerJoin(homeTeams, eq(events.homeTeamId, homeTeams.id))
    .innerJoin(awayTeams, eq(events.awayTeamId, awayTeams.id))
    .innerJoin(stadiums, eq(events.stadiumId, stadiums.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(asc(events.kickoffAt));

  const stats = await getEventStats();
  let cards = rows.map((r) => mapEvent(r as EventRow, stats));
  if (filters.q) {
    const q = filters.q.toLowerCase();
    cards = cards.filter((e) =>
      [e.title, e.competition.name, e.stadium.name, e.stadium.city, e.homeTeam.name, e.awayTeam.name]
        .some((v) => v.toLowerCase().includes(q)),
    );
  }
  if (filters.limit) cards = cards.slice(0, filters.limit);
  return cards;
}

async function getEventRow(where: SQL): Promise<EventRow | null> {
  const rows = await db
    .select({ event: events, competition: competitions, home: homeTeams, away: awayTeams, stadium: stadiums })
    .from(events)
    .innerJoin(competitions, eq(events.competitionId, competitions.id))
    .innerJoin(homeTeams, eq(events.homeTeamId, homeTeams.id))
    .innerJoin(awayTeams, eq(events.awayTeamId, awayTeams.id))
    .innerJoin(stadiums, eq(events.stadiumId, stadiums.id))
    .where(where)
    .limit(1);
  return (rows[0] as EventRow | undefined) ?? null;
}

export async function getEventCard(idOrSlug: string | number): Promise<EventCardDto> {
  const numeric = typeof idOrSlug === 'number' ? idOrSlug : /^\d+$/.test(idOrSlug) ? Number(idOrSlug) : NaN;
  const row = Number.isFinite(numeric)
    ? await getEventRow(eq(events.id, numeric))
    : await getEventRow(eq(events.slug, String(idOrSlug)));
  if (!row) throw new HttpError(404, 'Event not found.');
  const stats = await getEventStats();
  return mapEvent(row, stats);
}

export async function getStadiumCards(): Promise<StadiumDto[]> {
  const [stadiumRows, cards] = await Promise.all([
    db.select().from(stadiums).orderBy(asc(stadiums.id)),
    listEventCards(),
  ]);
  return stadiumRows.map((s) => {
    const evs = cards.filter((e) => e.stadium.id === s.id);
    return mapStadium(s, evs.length, evs[0] ?? null);
  });
}

export async function getStadiumBySlug(slug: string): Promise<StadiumDto> {
  const [s] = await db.select().from(stadiums).where(eq(stadiums.slug, slug)).limit(1);
  if (!s) throw new HttpError(404, 'Stadium not found.');
  const cards = await listEventCards({ stadiumId: s.id });
  return mapStadium(s, cards.length, cards[0] ?? null);
}

async function getSectionSummaries(event: EventCardDto): Promise<SectionSummaryDto[]> {
  const rows = await db
    .select({
      id: stadiumSections.id,
      code: stadiumSections.code,
      tier: stadiumSections.tier,
      category: stadiumSections.category,
      basePriceCents: stadiumSections.priceCents,
      centerX: stadiumSections.centerX,
      centerY: stadiumSections.centerY,
      centerZ: stadiumSections.centerZ,
      sortOrder: stadiumSections.sortOrder,
      total: sql<number>`count(${seats.id})::int`,
      available: sql<number>`(count(${seats.id}) filter (where ${seats.status} = 'active' and ${bookingSeats.id} is null))::int`,
    })
    .from(stadiumSections)
    .leftJoin(seats, eq(seats.sectionId, stadiumSections.id))
    .leftJoin(bookingSeats, and(eq(bookingSeats.seatId, seats.id), eq(bookingSeats.eventId, event.id)))
    .where(eq(stadiumSections.stadiumId, event.stadium.id))
    .groupBy(stadiumSections.id)
    .orderBy(asc(stadiumSections.sortOrder));

  return rows.map((r) => ({
    id: r.id, code: r.code, tier: r.tier as TierKey, category: r.category as SeatCategory,
    basePriceCents: r.basePriceCents, priceCents: eventPrice(r.basePriceCents, event.priceFactor),
    total: Number(r.total), available: Number(r.available),
    center: [r.centerX, r.centerY, r.centerZ],
    focus: [r.centerX * 0.955, r.centerY + 0.6, r.centerZ * 0.955],
  }));
}

export async function getEventDetail(idOrSlug: string | number): Promise<EventDetailDto> {
  const card = await getEventCard(idOrSlug);
  const sections = await getSectionSummaries(card);
  const [row] = await db.select({ description: events.description }).from(events).where(eq(events.id, card.id)).limit(1);
  return { ...card, description: row?.description ?? '', sections };
}

/** Full seat-level layout for the 3D stadium. Every seat row comes from PostgreSQL. */
export async function getStadiumLayout(eventId: number): Promise<StadiumLayoutDto> {
  const event = await getEventCard(eventId);
  // Only the snapshot DTO is needed for rendering; the live event state is fetched with it.
  const layoutSeats = await db
    .select({
      id: seats.id,
      sectionId: seats.sectionId,
      rowLabel: seats.rowLabel,
      seatNumber: seats.seatNumber,
      x: seats.x,
      y: seats.y,
      z: seats.z,
      rotation: seats.rotation,
      seatStatus: seats.status,
      takenId: bookingSeats.id,
    })
    .from(seats)
    .innerJoin(stadiumSections, eq(seats.sectionId, stadiumSections.id))
    .leftJoin(bookingSeats, and(eq(bookingSeats.seatId, seats.id), eq(bookingSeats.eventId, eventId)))
    .where(eq(stadiumSections.stadiumId, event.stadium.id))
    .orderBy(asc(stadiumSections.sortOrder), asc(seats.rowLabel), asc(seats.seatNumber));

  const [sectionRows, stadiumRow] = await Promise.all([
    db
      .select()
      .from(stadiumSections)
      .where(eq(stadiumSections.stadiumId, event.stadium.id))
      .orderBy(asc(stadiumSections.sortOrder)),
    db.select({ layout: stadiums.layout }).from(stadiums).where(eq(stadiums.id, event.stadium.id)).limit(1),
  ]);
  if (!stadiumRow[0]) throw new HttpError(404, 'Stadium not found.');
  const indexBySectionId = new Map(sectionRows.map((s, i) => [s.id, i]));

  // Focus point per section: average spectator-eye position in the middle row.
  interface Acc { sumX: number; sumY: number; sumZ: number; n: number; yMin: number; yMax: number }
  const acc = new Map<number, Acc>();
  for (const r of layoutSeats) {
    const a = acc.get(r.sectionId) ?? { sumX: 0, sumY: 0, sumZ: 0, n: 0, yMin: Infinity, yMax: -Infinity };
    a.sumX += r.x; a.sumZ += r.z; a.n++; a.yMin = Math.min(a.yMin, r.y); a.yMax = Math.max(a.yMax, r.y);
    acc.set(r.sectionId, a);
  }
  const midAcc = new Map<number, { x: number; y: number; z: number; n: number }>();
  for (const r of layoutSeats) {
    const a = acc.get(r.sectionId)!;
    const mid = (a.yMin + a.yMax) / 2;
    if (Math.abs(r.y - mid) > 0.36) continue;
    const m = midAcc.get(r.sectionId) ?? { x: 0, y: 0, z: 0, n: 0 };
    m.x += r.x; m.y += r.y; m.z += r.z; m.n++;
    midAcc.set(r.sectionId, m);
  }

  const counts = new Map<number, { total: number; available: number }>();
  const tuples: SeatTuple[] = [];
  for (const r of layoutSeats) {
    const idx = indexBySectionId.get(r.sectionId)!;
    const sec = sectionRows[idx];
    const state = r.takenId ? 1 : r.seatStatus === 'blocked' ? 2 : 0;
    const price = eventPrice(sec.priceCents, event.priceFactor);
    tuples.push([r.id, idx, r.rowLabel, r.seatNumber, r.x, r.y, r.z, r.rotation, state, price]);
    const c = counts.get(r.sectionId) ?? { total: 0, available: 0 };
    c.total++;
    if (state === 0) c.available++;
    counts.set(r.sectionId, c);
  }

  const sections: SectionSummaryDto[] = sectionRows.map((s) => {
    const m = midAcc.get(s.id);
    const c = counts.get(s.id) ?? { total: 0, available: 0 };
    return {
      id: s.id, code: s.code, tier: s.tier, category: s.category,
      basePriceCents: s.priceCents, priceCents: eventPrice(s.priceCents, event.priceFactor),
      total: c.total, available: c.available,
      center: [s.centerX, s.centerY, s.centerZ],
      focus: m && m.n > 0 ? [m.x / m.n, m.y / m.n + 1.22, m.z / m.n] : [s.centerX * 0.955, s.centerY + 0.6, s.centerZ * 0.955],
    };
  });

  return { event, stadium: event.stadium, layoutConfig: stadiumRow[0].layout, sections, seats: tuples, webgl: true };
}

/** Cancel expired pending bookings and release their seat locks. */
export async function expireStaleBookings(): Promise<number> {
  const now = new Date();
  const expired = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(and(eq(bookings.status, 'pending'), lt(bookings.expiresAt, now)));
  if (expired.length === 0) return 0;
  const ids = expired.map((e) => e.id);
  return db.transaction(async (tx) => {
    const still = await tx
      .select({ id: bookings.id })
      .from(bookings)
      .where(and(inArray(bookings.id, ids), eq(bookings.status, 'pending'), lt(bookings.expiresAt, now)));
    const stillIds = still.map((s) => s.id);
    if (stillIds.length === 0) return 0;
    await tx.delete(bookingSeats).where(inArray(bookingSeats.bookingId, stillIds));
    await tx
      .update(payments)
      .set({ status: 'failed', updatedAt: now })
      .where(and(inArray(payments.bookingId, stillIds), eq(payments.status, 'pending')));
    await tx
      .update(bookings)
      .set({ status: 'expired', updatedAt: now })
      .where(and(inArray(bookings.id, stillIds), eq(bookings.status, 'pending')));
    return stillIds.length;
  });
}

export { mapStadium };
