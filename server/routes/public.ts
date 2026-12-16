import { Router } from 'express';
import { asc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import { competitions, events, newsletterSubscribers, seats, stadiums, users } from '../db/schema.js';
import { asInt, HttpError } from '../lib/util.js';
import { validate } from '../lib/validate.js';
import {
  expireStaleBookings,
  getEventCard,
  getEventDetail,
  getStadiumBySlug,
  getStadiumCards,
  getStadiumLayout,
  listEventCards,
} from '../services/events.js';
import { verifyTicket } from '../services/bookings.js';

export const publicRouter = Router();

publicRouter.get('/health', async (_req, res) => {
  await db.execute(sql`select 1`);
  res.json({ ok: true, service: 'nexora-api', time: new Date().toISOString() });
});

publicRouter.get('/home', async (_req, res) => {
  await expireStaleBookings();
  const [allEvents, stadiumsList, compRows, seatCount, fanCount] = await Promise.all([
    listEventCards(),
    getStadiumCards(),
    db.select().from(competitions).orderBy(asc(competitions.id)),
    db.select({ count: sql<number>`count(*)::int` }).from(seats),
    db.select({ count: sql<number>`count(*)::int` }).from(users),
  ]);

  const featuredEvent = allEvents.find((e) => e.featured) ?? allEvents[0] ?? null;
  const featuredMatches = allEvents.filter((e) => e.featured).slice(0, 3);
  const competitionCards = compRows.map((c) => ({
    id: c.id, name: c.name, shortName: c.shortName, country: c.country, color: c.color,
    eventCount: allEvents.filter((e) => e.competition.id === c.id).length,
    nextEvent: allEvents.find((e) => e.competition.id === c.id) ?? null,
  }));
  const totalAvailable = allEvents.reduce((sum, e) => sum + e.available, 0);

  res.json({
    featuredEvent,
    featuredMatches,
    upcoming: allEvents.slice(0, 8),
    events: allEvents,
    stadiums: stadiumsList,
    competitions: competitionCards,
    stats: {
      events: allEvents.length,
      stadiums: stadiumsList.length,
      seats: Number(seatCount[0]?.count ?? 0),
      members: Number(fanCount[0]?.count ?? 0),
      seatsAvailable: totalAvailable,
    },
  });
});

publicRouter.get('/events', async (req, res) => {
  await expireStaleBookings();
  const q = req.query as Record<string, string | undefined>;
  const from = q.from ? new Date(q.from) : undefined;
  const to = q.to ? new Date(q.to) : undefined;
  const cards = await listEventCards({
    competitionId: q.competition ? asInt(q.competition, 0) || undefined : undefined,
    stadiumId: q.stadium ? asInt(q.stadium, 0) || undefined : undefined,
    sport: q.sport || undefined,
    q: q.q || undefined,
    featured: q.featured === 'true' ? true : undefined,
    from: from && !Number.isNaN(from.getTime()) ? from : undefined,
    to: to && !Number.isNaN(to.getTime()) ? to : undefined,
    limit: q.limit ? asInt(q.limit, 100) : undefined,
    includePast: q.includePast === 'true',
  });
  res.json({ events: cards });
});

publicRouter.get('/events/:id/layout', async (req, res) => {
  await expireStaleBookings();
  const id = asInt(req.params.id, NaN);
  if (!Number.isFinite(id)) throw new HttpError(400, 'Invalid event id.');
  const layout = await getStadiumLayout(id);
  res.setHeader('Cache-Control', 'no-store');
  res.json(layout);
});

publicRouter.get('/events/:slug', async (req, res) => {
  await expireStaleBookings();
  const detail = await getEventDetail(req.params.slug);
  res.json({ event: detail });
});

publicRouter.get('/stadiums', async (_req, res) => {
  await expireStaleBookings();
  res.json({ stadiums: await getStadiumCards() });
});

publicRouter.get('/stadiums/:slug', async (req, res) => {
  await expireStaleBookings();
  const stadium = await getStadiumBySlug(req.params.slug);
  const cards = await listEventCards({ stadiumId: stadium.id });
  res.json({ stadium, events: cards });
});

publicRouter.get('/competitions', async (_req, res) => {
  const rows = await db.select().from(competitions).orderBy(asc(competitions.id));
  res.json({ competitions: rows });
});

publicRouter.get('/tickets/:code/verify', async (req, res) => {
  const result = await verifyTicket(req.params.code);
  res.json(result);
});

const newsletterSchema = z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(254) });

publicRouter.post('/newsletter', async (req, res) => {
  const data = validate(newsletterSchema, req.body);
  await db.insert(newsletterSubscribers).values({ email: data.email }).onConflictDoNothing();
  res.status(201).json({ ok: true, message: 'You are on the list. Match-day drops are coming your way.' });
});

// Keep event ids valid for debugging tools when an event is requested by numeric slug.
publicRouter.get('/events/id/:id', async (req, res) => {
  const id = asInt(req.params.id, NaN);
  if (!Number.isFinite(id)) throw new HttpError(400, 'Invalid event id.');
  const event = await getEventCard(id);
  res.json({ event });
});
