import { Router } from 'express';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import { bookings } from '../db/schema.js';
import { attachUser, requireAuth } from '../lib/auth.js';
import { asInt, HttpError } from '../lib/util.js';
import { validate } from '../lib/validate.js';
import {
  cancelBooking,
  createBooking,
  getBookingDto,
  getTicketsForUser,
  payBooking,
} from '../services/bookings.js';
import { expireStaleBookings } from '../services/events.js';

export const bookingsRouter = Router();
bookingsRouter.use(attachUser, requireAuth);

const createSchema = z.object({
  eventId: z.coerce.number().int().positive(),
  seatIds: z.array(z.coerce.number().int().positive()).min(1, 'Select at least one seat.').max(8, 'You can reserve up to 8 seats per booking.'),
});

async function loadOwnedBooking(id: number, user: Express.Request['user']) {
  const [row] = await db.select({ userId: bookings.userId }).from(bookings).where(eq(bookings.id, id)).limit(1);
  if (!row) throw new HttpError(404, 'Booking not found.');
  if (row.userId !== user!.id && user!.role !== 'admin') throw new HttpError(403, 'You do not have access to this booking.');
  const dto = await getBookingDto(id);
  if (!dto) throw new HttpError(404, 'Booking not found.');
  return dto;
}

bookingsRouter.post('/', async (req, res) => {
  const data = validate(createSchema, req.body);
  const booking = await createBooking(req.user!.id, data);
  res.status(201).json({ booking });
});

bookingsRouter.get('/:id', async (req, res) => {
  const id = asInt(req.params.id, NaN);
  if (!Number.isFinite(id)) throw new HttpError(400, 'Invalid booking id.');
  await expireStaleBookings();
  const booking = await loadOwnedBooking(id, req.user);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ booking });
});

bookingsRouter.post('/:id/pay', async (req, res) => {
  const id = asInt(req.params.id, NaN);
  if (!Number.isFinite(id)) throw new HttpError(400, 'Invalid booking id.');
  const result = await payBooking(req.user!.id, id, req.user!.role === 'admin');
  res.json(result);
});

bookingsRouter.post('/:id/cancel', async (req, res) => {
  const id = asInt(req.params.id, NaN);
  if (!Number.isFinite(id)) throw new HttpError(400, 'Invalid booking id.');
  const booking = await cancelBooking(req.user!.id, id, req.user!.role === 'admin');
  res.json({ booking });
});

// ── Account overview (mounted at /api/me) ─────────────────────────
export const accountRouter = Router();
accountRouter.use(attachUser, requireAuth);

accountRouter.get('/overview', async (req, res) => {
  await expireStaleBookings();
  const user = req.user!;
  const rows = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(eq(bookings.userId, user.id))
    .orderBy(desc(bookings.createdAt));
  const dtos = await Promise.all(rows.map((r) => getBookingDto(r.id)));
  const bookingList = dtos.filter((b): b is NonNullable<typeof b> => Boolean(b));
  const tickets = await getTicketsForUser(user.id);
  const confirmed = bookingList.filter((b) => b.status === 'confirmed');
  res.json({
    bookings: bookingList,
    tickets,
    stats: {
      bookings: bookingList.length,
      tickets: tickets.length,
      upcoming: tickets.filter((t) => new Date(t.kickoffAt).getTime() > Date.now()).length,
      spendCents: confirmed.reduce((sum, b) => sum + b.totalCents, 0),
    },
  });
});

accountRouter.get('/tickets', async (req, res) => {
  res.json({ tickets: await getTicketsForUser(req.user!.id) });
});
