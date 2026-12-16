import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type { StadiumLayoutConfig } from '../../shared/layout.js';
import type {
  BookingStatus,
  EventStatus,
  PaymentProvider,
  PaymentStatus,
  Role,
  SeatCategory,
  TierKey,
} from '../../shared/types.js';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    role: text('role').$type<Role>().notNull().default('user'),
    phone: text('phone'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('users_email_unique').on(t.email)],
);

export const sessions = pgTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('sessions_user_idx').on(t.userId), index('sessions_expiry_idx').on(t.expiresAt)],
);

export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('password_reset_token_hash_unique').on(t.tokenHash), index('password_reset_user_idx').on(t.userId)],
);

export const teams = pgTable('teams', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  shortName: text('short_name').notNull(),
  city: text('city').notNull().default(''),
  primaryColor: text('primary_color').notNull().default('#C8FF3D'),
  secondaryColor: text('secondary_color').notNull().default('#050706'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const competitions = pgTable('competitions', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  shortName: text('short_name').notNull(),
  country: text('country').notNull().default(''),
  color: text('color').notNull().default('#C8FF3D'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const stadiums = pgTable(
  'stadiums',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    city: text('city').notNull(),
    country: text('country').notNull(),
    capacity: integer('capacity').notNull().default(0),
    description: text('description').notNull().default(''),
    image: text('image').notNull().default('/images/stadium-arena.jpg'),
    accent: text('accent').notNull().default('#C8FF3D'),
    layout: jsonb('layout').$type<StadiumLayoutConfig>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('stadiums_slug_unique').on(t.slug)],
);

export const stadiumSections = pgTable(
  'stadium_sections',
  {
    id: serial('id').primaryKey(),
    stadiumId: integer('stadium_id').notNull().references(() => stadiums.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    tier: text('tier').$type<TierKey>().notNull(),
    category: text('category').$type<SeatCategory>().notNull(),
    priceCents: integer('price_cents').notNull(),
    centerX: real('center_x').notNull().default(0),
    centerY: real('center_y').notNull().default(0),
    centerZ: real('center_z').notNull().default(0),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('stadium_sections_stadium_code_unique').on(t.stadiumId, t.code),
    index('stadium_sections_stadium_idx').on(t.stadiumId),
  ],
);

export const seats = pgTable(
  'seats',
  {
    id: serial('id').primaryKey(),
    sectionId: integer('section_id').notNull().references(() => stadiumSections.id, { onDelete: 'cascade' }),
    rowLabel: text('row_label').notNull(),
    seatNumber: integer('seat_number').notNull(),
    x: real('x').notNull(),
    y: real('y').notNull(),
    z: real('z').notNull(),
    rotation: real('rotation').notNull(),
    status: text('status').$type<'active' | 'blocked'>().notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('seats_section_row_number_unique').on(t.sectionId, t.rowLabel, t.seatNumber),
    index('seats_section_idx').on(t.sectionId),
  ],
);

export const events = pgTable(
  'events',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    sport: text('sport').notNull().default('Football'),
    competitionId: integer('competition_id').notNull().references(() => competitions.id, { onDelete: 'restrict' }),
    homeTeamId: integer('home_team_id').notNull().references(() => teams.id, { onDelete: 'restrict' }),
    awayTeamId: integer('away_team_id').notNull().references(() => teams.id, { onDelete: 'restrict' }),
    stadiumId: integer('stadium_id').notNull().references(() => stadiums.id, { onDelete: 'restrict' }),
    kickoffAt: timestamp('kickoff_at', { withTimezone: true }).notNull(),
    status: text('status').$type<EventStatus>().notNull().default('on_sale'),
    priceFactor: integer('price_factor').notNull().default(100),
    featured: boolean('featured').notNull().default(false),
    description: text('description').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('events_slug_unique').on(t.slug),
    index('events_kickoff_idx').on(t.kickoffAt),
    index('events_stadium_idx').on(t.stadiumId),
    index('events_competition_idx').on(t.competitionId),
  ],
);

export const bookings = pgTable(
  'bookings',
  {
    id: serial('id').primaryKey(),
    reference: text('reference').notNull(),
    userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    eventId: integer('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
    status: text('status').$type<BookingStatus>().notNull().default('pending'),
    totalCents: integer('total_cents').notNull(),
    currency: text('currency').notNull().default('EUR'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('bookings_reference_unique').on(t.reference),
    index('bookings_user_idx').on(t.userId),
    index('bookings_event_idx').on(t.eventId),
    index('bookings_status_expiry_idx').on(t.status, t.expiresAt),
  ],
);

export const bookingSeats = pgTable(
  'booking_seats',
  {
    id: serial('id').primaryKey(),
    bookingId: integer('booking_id').notNull().references(() => bookings.id, { onDelete: 'cascade' }),
    eventId: integer('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
    seatId: integer('seat_id').notNull().references(() => seats.id, { onDelete: 'cascade' }),
    priceCents: integer('price_cents').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('booking_seats_event_seat_unique').on(t.eventId, t.seatId),
    index('booking_seats_booking_idx').on(t.bookingId),
    index('booking_seats_event_idx').on(t.eventId),
  ],
);

export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    bookingId: integer('booking_id').notNull().references(() => bookings.id, { onDelete: 'cascade' }),
    userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider').$type<PaymentProvider>().notNull().default('demo'),
    providerRef: text('provider_ref'),
    amountCents: integer('amount_cents').notNull(),
    currency: text('currency').notNull().default('EUR'),
    status: text('status').$type<PaymentStatus>().notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('payments_booking_idx').on(t.bookingId),
    index('payments_user_idx').on(t.userId),
    uniqueIndex('payments_provider_ref_unique').on(t.providerRef),
  ],
);

export const tickets = pgTable(
  'tickets',
  {
    id: serial('id').primaryKey(),
    ticketCode: text('ticket_code').notNull(),
    bookingId: integer('booking_id').notNull().references(() => bookings.id, { onDelete: 'cascade' }),
    bookingSeatId: integer('booking_seat_id').notNull().references(() => bookingSeats.id, { onDelete: 'cascade' }),
    eventId: integer('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
    seatId: integer('seat_id').notNull().references(() => seats.id, { onDelete: 'cascade' }),
    userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('tickets_code_unique').on(t.ticketCode),
    uniqueIndex('tickets_booking_seat_unique').on(t.bookingSeatId),
    index('tickets_user_idx').on(t.userId),
    index('tickets_booking_idx').on(t.bookingId),
    index('tickets_event_idx').on(t.eventId),
  ],
);

export const newsletterSubscribers = pgTable(
  'newsletter_subscribers',
  {
    id: serial('id').primaryKey(),
    email: text('email').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('newsletter_email_unique').on(t.email)],
);
