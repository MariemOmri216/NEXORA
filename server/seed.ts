import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import {
  STADIUM_LAYOUTS,
  eventPrice,
  generateStadiumLayout,
  type GeneratedSection,
} from '../shared/layout.js';
import { closeDatabase, db, initDatabase, client } from './db/index.js';
import {
  bookingSeats,
  bookings,
  competitions,
  events,
  newsletterSubscribers,
  payments,
  seats,
  stadiumSections,
  stadiums,
  teams,
  tickets,
  users,
} from './db/schema.js';
import { mulberry32, randomCode } from './lib/util.js';

const TEAM_SEED = [
  { name: 'Arsenal', shortName: 'ARS', city: 'London', primaryColor: '#EF0107', secondaryColor: '#FFFFFF' },
  { name: 'Manchester City', shortName: 'MCI', city: 'Manchester', primaryColor: '#6CABDD', secondaryColor: '#10264E' },
  { name: 'Liverpool', shortName: 'LIV', city: 'Liverpool', primaryColor: '#C8102E', secondaryColor: '#F6EB61' },
  { name: 'Real Madrid', shortName: 'RMA', city: 'Madrid', primaryColor: '#F3F3F3', secondaryColor: '#1C2C6B' },
  { name: 'Barcelona', shortName: 'BAR', city: 'Barcelona', primaryColor: '#A50044', secondaryColor: '#FFED02' },
  { name: 'Atlético Madrid', shortName: 'ATM', city: 'Madrid', primaryColor: '#CB3524', secondaryColor: '#262E62' },
  { name: 'Bayern München', shortName: 'FCB', city: 'Munich', primaryColor: '#DC052D', secondaryColor: '#0066B2' },
  { name: 'Borussia Dortmund', shortName: 'BVB', city: 'Dortmund', primaryColor: '#FDE100', secondaryColor: '#111111' },
  { name: 'Paris Saint-Germain', shortName: 'PSG', city: 'Paris', primaryColor: '#004170', secondaryColor: '#DA291C' },
  { name: 'Inter', shortName: 'INT', city: 'Milan', primaryColor: '#0068A8', secondaryColor: '#111111' },
];

const COMPETITION_SEED = [
  { name: 'Premier League', shortName: 'PL', country: 'England', color: '#D8FF3E' },
  { name: 'UEFA Champions League', shortName: 'UCL', country: 'Europe', color: '#6C8CFF' },
  { name: 'La Liga', shortName: 'LALIGA', country: 'Spain', color: '#FF6B6B' },
  { name: 'Bundesliga', shortName: 'BUND', country: 'Germany', color: '#FF5A5A' },
];

const STADIUM_SEED = [
  {
    slug: 'nexora-arena',
    name: 'NEXORA Arena',
    city: 'London',
    country: 'England',
    image: '/images/stadium-arena.jpg',
    accent: '#C8FF3D',
    description:
      'The flagship NEXORA venue. A 20,000-seat futuristic bowl wrapped in a kinetic lime facade, with the steepest upper deck in the league and a club level built around the halfway line.',
  },
  {
    slug: 'lumen-park',
    name: 'Lumen Park',
    city: 'Manchester',
    country: 'England',
    image: '/images/stadium-lumen.jpg',
    accent: '#6FD6FF',
    description:
      'A tight, loud English football ground reimagined for the digital age. Close stands, a glowing glass roof ring and one of the most intimidating atmospheres in Europe.',
  },
  {
    slug: 'estadio-prisma',
    name: 'Estadio Prisma',
    city: 'Madrid',
    country: 'Spain',
    image: '/images/stadium-prisma.jpg',
    accent: '#FFB86B',
    description:
      'Madrid’s prismatic temple of football. A sweeping three-tier bowl with panoramic views from every seat and a club level famous for its sunset kick-offs.',
  },
];

interface EventSeed {
  slug: string;
  comp: string;
  home: string;
  away: string;
  stadium: string;
  days: number;
  hour: number;
  featured: boolean;
  factor: number;
  soldRate: number;
  blurb: string;
}

const EVENT_SEED: EventSeed[] = [
  {
    slug: 'arsenal-vs-manchester-city', comp: 'PL', home: 'ARS', away: 'MCI', stadium: 'nexora-arena',
    days: 4, hour: 19, featured: true, factor: 125, soldRate: 0.085,
    blurb: 'The title race hits NEXORA Arena. Two of the sharpest pressing sides in Europe meet under the lights in a match that could define the season.',
  },
  {
    slug: 'real-madrid-vs-barcelona', comp: 'LALIGA', home: 'RMA', away: 'BAR', stadium: 'estadio-prisma',
    days: 9, hour: 19, featured: true, factor: 150, soldRate: 0.12,
    blurb: 'El Clásico returns to Madrid. The greatest rivalry in club football, played in the prismatic bowl of Estadio Prisma.',
  },
  {
    slug: 'psg-vs-bayern-munich', comp: 'UCL', home: 'PSG', away: 'FCB', stadium: 'nexora-arena',
    days: 14, hour: 19, featured: true, factor: 140, soldRate: 0.07,
    blurb: 'A European heavyweight collision. Parisian flair against Bavarian precision, with a place in the next round on the line.',
  },
  {
    slug: 'liverpool-vs-arsenal', comp: 'PL', home: 'LIV', away: 'ARS', stadium: 'lumen-park',
    days: 7, hour: 16, featured: false, factor: 115, soldRate: 0.1,
    blurb: 'Anfield-style noise moves to Lumen Park as Liverpool host Arsenal in a high-tempo Premier League blockbuster.',
  },
  {
    slug: 'manchester-city-vs-liverpool', comp: 'PL', home: 'MCI', away: 'LIV', stadium: 'nexora-arena',
    days: 18, hour: 17, featured: false, factor: 120, soldRate: 0.055,
    blurb: 'Two modern Premier League giants go head to head. Expect relentless pressing, quick transitions and goals.',
  },
  {
    slug: 'atletico-madrid-vs-real-madrid', comp: 'LALIGA', home: 'ATM', away: 'RMA', stadium: 'estadio-prisma',
    days: 21, hour: 20, featured: false, factor: 130, soldRate: 0.09,
    blurb: 'The Madrid derby. Atlético’s low block against Real Madrid’s star power in a night of pure tension.',
  },
  {
    slug: 'barcelona-vs-atletico-madrid', comp: 'LALIGA', home: 'BAR', away: 'ATM', stadium: 'estadio-prisma',
    days: 26, hour: 18, featured: false, factor: 120, soldRate: 0.045,
    blurb: 'Barcelona’s possession game meets Atlético’s ruthless counter-attack in a crucial La Liga clash.',
  },
  {
    slug: 'dortmund-vs-bayern-munich', comp: 'UCL', home: 'BVB', away: 'FCB', stadium: 'lumen-park',
    days: 31, hour: 19, featured: false, factor: 135, soldRate: 0.11,
    blurb: 'Der Klassiker goes European. The Yellow Wall travels to Lumen Park for a knockout night to remember.',
  },
  {
    slug: 'inter-vs-psg', comp: 'UCL', home: 'INT', away: 'PSG', stadium: 'nexora-arena',
    days: 38, hour: 19, featured: false, factor: 130, soldRate: 0.06,
    blurb: 'Italian tactical discipline against Parisian speed. A chess match with explosive pieces on both sides.',
  },
  {
    slug: 'arsenal-vs-real-madrid', comp: 'UCL', home: 'ARS', away: 'RMA', stadium: 'nexora-arena',
    days: 45, hour: 19, featured: false, factor: 160, soldRate: 0.14,
    blurb: 'The competition’s most decorated club visits the NEXORA Arena. A European night of the highest order.',
  },
  {
    slug: 'manchester-city-vs-dortmund', comp: 'UCL', home: 'MCI', away: 'BVB', stadium: 'lumen-park',
    days: 12, hour: 19, featured: false, factor: 125, soldRate: 0.075,
    blurb: 'Manchester City’s control faces Dortmund’s fearless youth in a decisive European group fixture.',
  },
  {
    slug: 'bayern-munich-vs-inter', comp: 'UCL', home: 'FCB', away: 'INT', stadium: 'nexora-arena',
    days: 52, hour: 19, featured: false, factor: 120, soldRate: 0.04,
    blurb: 'Bayern host Inter with the group summit in sight. Power, precision and European pedigree under one roof.',
  },
];

function kickoffAt(days: number, hour: number): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(hour, 0, 0, 0);
  if (d.getTime() < Date.now() + 24 * 3600 * 1000) d.setUTCDate(d.getUTCDate() + 2);
  return d;
}

export async function seedDatabase(force = false): Promise<boolean> {
  await initDatabase();
  const existing = await db.select({ id: users.id }).from(users).limit(1);
  if (existing.length > 0 && !force) return false;

  if (force) {
    await client.exec(
      'TRUNCATE TABLE newsletter_subscribers, tickets, payments, booking_seats, bookings, events, seats, stadium_sections, stadiums, competitions, teams, password_reset_tokens, sessions, users RESTART IDENTITY CASCADE',
    );
  }

  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@nexora.example').toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'NexoraAdmin!2026';
  const fanEmail = (process.env.SEED_USER_EMAIL || 'fan@nexora.example').toLowerCase();
  const fanPassword = process.env.SEED_USER_PASSWORD || 'NexoraFan!2026';

  const adminHash = await bcrypt.hash(adminPassword, 10);
  const fanHash = await bcrypt.hash(fanPassword, 10);
  const fanHash2 = await bcrypt.hash('NexoraFan!2026', 10);

  const log: string[] = [];

  await db.transaction(async (tx) => {
    // ── Users ──────────────────────────────────────────────────────
    const userRows = await tx
      .insert(users)
      .values([
        { name: 'NEXORA Control', email: adminEmail, passwordHash: adminHash, role: 'admin', phone: '+44 20 7946 0100' },
        { name: 'Jordan Blake', email: fanEmail, passwordHash: fanHash, role: 'user', phone: '+44 7700 900123' },
        { name: 'Alex Morgan', email: 'alex@nexora.example', passwordHash: fanHash2, role: 'user' },
        { name: 'Sofia Reyes', email: 'sofia@nexora.example', passwordHash: fanHash2, role: 'user' },
        { name: 'Liam Carter', email: 'liam@nexora.example', passwordHash: fanHash2, role: 'user' },
        { name: 'Amara Okafor', email: 'amara@nexora.example', passwordHash: fanHash2, role: 'user' },
        { name: 'Noah Fischer', email: 'noah@nexora.example', passwordHash: fanHash2, role: 'user' },
      ])
      .returning({ id: users.id, name: users.name });
    const fanIds = userRows.slice(1).map((u) => u.id);

    // Background season members. Bulk historical bookings are distributed across these
    // accounts so the six named demo fans keep a small, readable ticket wallet.
    const MEMBER_COUNT = 90;
    const memberRows = await tx
      .insert(users)
      .values(
        Array.from({ length: MEMBER_COUNT }, (_, i) => {
          const n = String(i + 1).padStart(3, '0');
          return { name: `Season Member ${n}`, email: `member${n}@nexora.example`, passwordHash: fanHash2, role: 'user' as const };
        }),
      )
      .returning({ id: users.id });
    const memberIds = memberRows.map((u) => u.id);

    // ── Teams & competitions ───────────────────────────────────────
    const teamRows = await tx.insert(teams).values(TEAM_SEED).returning({ id: teams.id, shortName: teams.shortName });
    const teamId = new Map(teamRows.map((t) => [t.shortName, t.id]));
    const compRows = await tx.insert(competitions).values(COMPETITION_SEED).returning({ id: competitions.id, shortName: competitions.shortName });
    const compId = new Map(compRows.map((c) => [c.shortName, c.id]));

    // ── Stadiums, sections, seats ──────────────────────────────────
    interface StadiumSeat {
      seatId: number;
      sectionCode: string;
      tier: 'lower' | 'premium' | 'upper';
      category: 'standard' | 'premium' | 'vip';
      priceCents: number;
      row: string;
      number: number;
    }

    const stadiumId = new Map<string, number>();
    const stadiumSeats = new Map<string, StadiumSeat[]>();
    const stadiumCapacity = new Map<string, number>();
    const blockedByStadium = new Map<string, Set<number>>();
    const groupByStadium = new Map<string, Map<string, StadiumSeat[]>>();

    for (const s of STADIUM_SEED) {
      const config = STADIUM_LAYOUTS[s.slug];
      const layout = generateStadiumLayout(config);
      const [st] = await tx
        .insert(stadiums)
        .values({
          slug: s.slug, name: s.name, city: s.city, country: s.country,
          capacity: layout.seatCount, description: s.description, image: s.image, accent: s.accent, layout: config,
        })
        .returning({ id: stadiums.id });
      stadiumId.set(s.slug, st.id);
      stadiumCapacity.set(s.slug, layout.seatCount);

      const sectionRows = layout.sections.map((sec, idx) => ({
        stadiumId: st.id, code: sec.code, tier: sec.tier, category: sec.category,
        priceCents: sec.priceCents, centerX: sec.center[0], centerY: sec.center[1], centerZ: sec.center[2], sortOrder: idx,
      }));
      const insertedSections = await tx.insert(stadiumSections).values(sectionRows).returning({ id: stadiumSections.id });
      const sectionIdByIndex = insertedSections.map((r) => r.id);

      const allSeats: StadiumSeat[] = [];
      const groups = new Map<string, StadiumSeat[]>();
      const chunkSize = 900;

      for (let startSec = 0; startSec < layout.sections.length; startSec += 8) {
        const slice: { sec: GeneratedSection; secIndex: number }[] = [];
        for (let i = startSec; i < Math.min(startSec + 8, layout.sections.length); i++) slice.push({ sec: layout.sections[i], secIndex: i });
        const rows: (typeof seats.$inferInsert)[] = [];
        const meta: Omit<StadiumSeat, 'seatId'>[] = [];
        for (const { sec, secIndex } of slice) {
          for (const seat of sec.seats) {
            rows.push({
              sectionId: sectionIdByIndex[secIndex], rowLabel: seat.row, seatNumber: seat.number,
              x: seat.x, y: seat.y, z: seat.z, rotation: seat.rot, status: 'active',
            });
            meta.push({ sectionCode: sec.code, tier: sec.tier, category: sec.category, priceCents: sec.priceCents, row: seat.row, number: seat.number });
          }
        }
        for (let off = 0; off < rows.length; off += chunkSize) {
          const chunk = rows.slice(off, off + chunkSize);
          const returned = await tx.insert(seats).values(chunk).returning({ id: seats.id });
          returned.forEach((r, i) => {
            const m = meta[off + i];
            const full: StadiumSeat = { seatId: r.id, ...m };
            allSeats.push(full);
            const key = `${m.sectionCode}|${m.row}`;
            const g = groups.get(key);
            if (g) g.push(full);
            else groups.set(key, [full]);
          });
        }
      }

      // A few seats are held back by the venue (not for sale).
      const rngBlock = mulberry32(1337 + st.id * 97);
      const blocked = new Set<number>();
      const blockedIds: number[] = [];
      while (blocked.size < 14) {
        const pick = allSeats[Math.floor(rngBlock() * allSeats.length)];
        if (!blocked.has(pick.seatId)) {
          blocked.add(pick.seatId);
          blockedIds.push(pick.seatId);
        }
      }
      for (const id of blockedIds) await tx.update(seats).set({ status: 'blocked' }).where(eq(seats.id, id));

      stadiumSeats.set(s.slug, allSeats);
      blockedByStadium.set(s.slug, blocked);
      groupByStadium.set(s.slug, groups);
      log.push(`${s.name}: ${layout.seatCount.toLocaleString()} seats / ${layout.sections.length} sections`);
    }

    // ── Events ─────────────────────────────────────────────────────
    const eventId = new Map<string, number>();
    for (const e of EVENT_SEED) {
      const home = TEAM_SEED.find((t) => t.shortName === e.home)!;
      const away = TEAM_SEED.find((t) => t.shortName === e.away)!;
      const comp = COMPETITION_SEED.find((c) => c.shortName === e.comp)!;
      const k = kickoffAt(e.days, e.hour);
      const [ev] = await tx
        .insert(events)
        .values({
          slug: e.slug, title: `${home.name} vs ${away.name}`, sport: 'Football',
          competitionId: compId.get(e.comp)!, homeTeamId: teamId.get(e.home)!, awayTeamId: teamId.get(e.away)!,
          stadiumId: stadiumId.get(e.stadium)!, kickoffAt: k, status: 'on_sale', priceFactor: e.factor,
          featured: e.featured, description: e.blurb,
        })
        .returning({ id: events.id });
      eventId.set(e.slug, ev.id);

      // ── Demo bookings so availability reflects real database rows ──
      const allSeats = stadiumSeats.get(e.stadium)!;
      const groups = [...groupByStadium.get(e.stadium)!.values()];
      const blocked = blockedByStadium.get(e.stadium)!;
      const taken = new Set<number>();
      const target = Math.floor(allSeats.length * e.soldRate);
      let sold = 0;
      const rng = mulberry32(9001 + ev.id * 7919);
      let guard = 0;

      const writeDemoBooking = async (picks: StadiumSeat[], userId: number, created: Date) => {
        picks.forEach((p) => taken.add(p.seatId));
        const prices = picks.map((p) => eventPrice(p.priceCents, e.factor));
        const total = prices.reduce((a, b) => a + b, 0);
        const [bk] = await tx
          .insert(bookings)
          .values({
            reference: randomCode(6, 'NXR-'), userId, eventId: ev.id, status: 'confirmed', totalCents: total,
            currency: 'EUR', expiresAt: new Date(created.getTime() + 15 * 60000), createdAt: created, updatedAt: created,
          })
          .returning({ id: bookings.id });
        const bsRows = await tx
          .insert(bookingSeats)
          .values(picks.map((p, i) => ({ bookingId: bk.id, eventId: ev.id, seatId: p.seatId, priceCents: prices[i], createdAt: created })))
          .returning({ id: bookingSeats.id });
        await tx.insert(payments).values({
          bookingId: bk.id, userId, provider: 'demo', providerRef: null, amountCents: total, currency: 'EUR',
          status: 'demo_paid', createdAt: created, updatedAt: created,
        });
        await tx.insert(tickets).values(
          bsRows.map((row, i) => ({
            ticketCode: randomCode(10, 'NXT-'), bookingId: bk.id, bookingSeatId: row.id, eventId: ev.id,
            seatId: picks[i].seatId, userId, createdAt: created,
          })),
        );
      };

      while (sold < target && guard < 20000) {
        guard++;
        // Weighted pick: 48% lower, 22% club, 30% upper.
        const roll = rng();
        const wantTier = roll < 0.48 ? 'lower' : roll < 0.7 ? 'premium' : 'upper';
        const tierGroups = groups.filter((g) => g[0].tier === wantTier);
        const g = tierGroups[Math.floor(rng() * tierGroups.length)];
        if (!g || g.length < 2) continue;
        const size = Math.min(g.length, 2 + Math.floor(rng() * 5));
        const startIdx = Math.floor(rng() * Math.max(1, g.length - size + 1));
        const picks: StadiumSeat[] = [];
        for (let i = startIdx; i < g.length && picks.length < size; i++) {
          const s = g[i];
          if (!taken.has(s.seatId) && !blocked.has(s.seatId)) {
            picks.push(s);
            if (i + 1 < g.length && (taken.has(g[i + 1].seatId) || blocked.has(g[i + 1].seatId))) break;
          } else if (picks.length === 0) {
            // start later in the row
          } else break;
        }
        if (picks.length < 2) continue;
        const userId = memberIds[Math.floor(rng() * memberIds.length)];
        const created = new Date(Date.now() - Math.floor(rng() * 18 * 86400000) - Math.floor(rng() * 12 * 3600000));
        await writeDemoBooking(picks, userId, created);
        sold += picks.length;
      }

      // One curated booking per event for a named demo fan, so their account has a
      // realistic wallet of upcoming digital tickets (2–3 bookings each).
      const namedFan = fanIds[EVENT_SEED.indexOf(e) % fanIds.length];
      for (let attempt = 0; attempt < 60; attempt++) {
        const g = groups[Math.floor(rng() * groups.length)];
        const free = g.filter((s) => !taken.has(s.seatId) && !blocked.has(s.seatId));
        if (free.length < 2) continue;
        const size = Math.min(free.length, 2 + Math.floor(rng() * 2));
        const start = Math.floor(rng() * Math.max(1, free.length - size + 1));
        const picks = free.slice(start, start + size);
        const created = new Date(Date.now() - Math.floor(rng() * 9 * 86400000) - Math.floor(rng() * 12 * 3600000));
        await writeDemoBooking(picks, namedFan, created);
        sold += picks.length;
        break;
      }
    }

    // A couple of newsletter subscribers for the admin view.
    await tx.insert(newsletterSubscribers).values([
      { email: 'matchday@nexora.example' },
      { email: 'ultras@nexora.example' },
    ]).onConflictDoNothing();
  });

  console.log(`[seed] NEXORA data ready — ${log.join(' | ')}`);
  return true;
}

const isDirectRun = process.argv[1] && /seed\.(ts|js)$/.test(process.argv[1]);
if (isDirectRun) {
  const force = process.argv.includes('--reset');
  seedDatabase(force)
    .then(async (seeded) => {
      console.log(seeded ? '[seed] complete' : '[seed] database already has users; nothing to do');
      await closeDatabase();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('[seed] failed', err);
      await closeDatabase().catch(() => undefined);
      process.exit(1);
    });
}
