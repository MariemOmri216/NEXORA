import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import * as schema from './schema.js';

const DDL = `
CREATE TABLE IF NOT EXISTS users (
  id serial PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  phone text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users (email);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id);
CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS password_reset_token_hash_unique ON password_reset_tokens (token_hash);
CREATE INDEX IF NOT EXISTS password_reset_user_idx ON password_reset_tokens (user_id);

CREATE TABLE IF NOT EXISTS teams (
  id serial PRIMARY KEY,
  name text NOT NULL,
  short_name text NOT NULL,
  city text NOT NULL DEFAULT '',
  primary_color text NOT NULL DEFAULT '#C8FF3D',
  secondary_color text NOT NULL DEFAULT '#050706',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS competitions (
  id serial PRIMARY KEY,
  name text NOT NULL,
  short_name text NOT NULL,
  country text NOT NULL DEFAULT '',
  color text NOT NULL DEFAULT '#C8FF3D',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stadiums (
  id serial PRIMARY KEY,
  slug text NOT NULL,
  name text NOT NULL,
  city text NOT NULL,
  country text NOT NULL,
  capacity integer NOT NULL DEFAULT 0,
  description text NOT NULL DEFAULT '',
  image text NOT NULL DEFAULT '/images/stadium-arena.jpg',
  accent text NOT NULL DEFAULT '#C8FF3D',
  layout jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS stadiums_slug_unique ON stadiums (slug);

CREATE TABLE IF NOT EXISTS stadium_sections (
  id serial PRIMARY KEY,
  stadium_id integer NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
  code text NOT NULL,
  tier text NOT NULL CHECK (tier IN ('lower','premium','upper')),
  category text NOT NULL CHECK (category IN ('standard','premium','vip')),
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  center_x real NOT NULL DEFAULT 0,
  center_y real NOT NULL DEFAULT 0,
  center_z real NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS stadium_sections_stadium_code_unique ON stadium_sections (stadium_id, code);
CREATE INDEX IF NOT EXISTS stadium_sections_stadium_idx ON stadium_sections (stadium_id);

CREATE TABLE IF NOT EXISTS seats (
  id serial PRIMARY KEY,
  section_id integer NOT NULL REFERENCES stadium_sections(id) ON DELETE CASCADE,
  row_label text NOT NULL,
  seat_number integer NOT NULL,
  x real NOT NULL,
  y real NOT NULL,
  z real NOT NULL,
  rotation real NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS seats_section_row_number_unique ON seats (section_id, row_label, seat_number);
CREATE INDEX IF NOT EXISTS seats_section_idx ON seats (section_id);

CREATE TABLE IF NOT EXISTS events (
  id serial PRIMARY KEY,
  slug text NOT NULL,
  title text NOT NULL,
  sport text NOT NULL DEFAULT 'Football',
  competition_id integer NOT NULL REFERENCES competitions(id) ON DELETE RESTRICT,
  home_team_id integer NOT NULL REFERENCES teams(id) ON DELETE RESTRICT,
  away_team_id integer NOT NULL REFERENCES teams(id) ON DELETE RESTRICT,
  stadium_id integer NOT NULL REFERENCES stadiums(id) ON DELETE RESTRICT,
  kickoff_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'on_sale' CHECK (status IN ('on_sale','sold_out','completed','cancelled')),
  price_factor integer NOT NULL DEFAULT 100 CHECK (price_factor > 0),
  featured boolean NOT NULL DEFAULT false,
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS events_slug_unique ON events (slug);
CREATE INDEX IF NOT EXISTS events_kickoff_idx ON events (kickoff_at);
CREATE INDEX IF NOT EXISTS events_stadium_idx ON events (stadium_id);
CREATE INDEX IF NOT EXISTS events_competition_idx ON events (competition_id);

CREATE TABLE IF NOT EXISTS bookings (
  id serial PRIMARY KEY,
  reference text NOT NULL,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id integer NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','cancelled','expired')),
  total_cents integer NOT NULL CHECK (total_cents >= 0),
  currency text NOT NULL DEFAULT 'EUR',
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS bookings_reference_unique ON bookings (reference);
CREATE INDEX IF NOT EXISTS bookings_user_idx ON bookings (user_id);
CREATE INDEX IF NOT EXISTS bookings_event_idx ON bookings (event_id);
CREATE INDEX IF NOT EXISTS bookings_status_expiry_idx ON bookings (status, expires_at);

CREATE TABLE IF NOT EXISTS booking_seats (
  id serial PRIMARY KEY,
  booking_id integer NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  event_id integer NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  seat_id integer NOT NULL REFERENCES seats(id) ON DELETE CASCADE,
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS booking_seats_event_seat_unique ON booking_seats (event_id, seat_id);
CREATE INDEX IF NOT EXISTS booking_seats_booking_idx ON booking_seats (booking_id);
CREATE INDEX IF NOT EXISTS booking_seats_event_idx ON booking_seats (event_id);

CREATE TABLE IF NOT EXISTS payments (
  id serial PRIMARY KEY,
  booking_id integer NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'demo' CHECK (provider IN ('demo','stripe')),
  provider_ref text,
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  currency text NOT NULL DEFAULT 'EUR',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','demo_paid','paid','failed','refunded')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payments_booking_idx ON payments (booking_id);
CREATE INDEX IF NOT EXISTS payments_user_idx ON payments (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS payments_provider_ref_unique ON payments (provider_ref);

CREATE TABLE IF NOT EXISTS tickets (
  id serial PRIMARY KEY,
  ticket_code text NOT NULL,
  booking_id integer NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  booking_seat_id integer NOT NULL REFERENCES booking_seats(id) ON DELETE CASCADE,
  event_id integer NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  seat_id integer NOT NULL REFERENCES seats(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS tickets_code_unique ON tickets (ticket_code);
CREATE UNIQUE INDEX IF NOT EXISTS tickets_booking_seat_unique ON tickets (booking_seat_id);
CREATE INDEX IF NOT EXISTS tickets_user_idx ON tickets (user_id);
CREATE INDEX IF NOT EXISTS tickets_booking_idx ON tickets (booking_id);
CREATE INDEX IF NOT EXISTS tickets_event_idx ON tickets (event_id);

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id serial PRIMARY KEY,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS newsletter_email_unique ON newsletter_subscribers (email);
`;

export type Database = PgliteDatabase<typeof schema>;

export let client: PGlite;
export let db: Database;

export function dataDir(): string {
  return path.resolve(process.cwd(), process.env.PGLITE_DATA_DIR || 'server/data/nexora');
}

export async function initDatabase(): Promise<Database> {
  if (db) return db;
  const dir = dataDir();
  fs.mkdirSync(dir, { recursive: true });
  client = new PGlite(dir);
  await client.waitReady;
  await client.exec(DDL);
  db = drizzle(client, { schema });
  return db;
}

export async function closeDatabase(): Promise<void> {
  if (client) await client.close();
}

export { schema };
