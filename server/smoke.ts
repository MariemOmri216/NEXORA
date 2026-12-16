/**
 * NEXORA API smoke test — runs real user journeys against a running server.
 * Usage: npm run smoke            (expects API at http://127.0.0.1:4000)
 *        SMOKE_URL=... npm run smoke
 */
import 'dotenv/config';

const BASE = (process.env.SMOKE_URL || 'http://127.0.0.1:4000').replace(/\/$/, '');
let passed = 0;
let failed = 0;
const failures: string[] = [];

function check(name: string, cond: unknown, detail?: unknown) {
  if (cond) {
    passed += 1;
    console.log(`  PASS  ${name}`);
  } else {
    failed += 1;
    failures.push(name);
    console.log(`  FAIL  ${name}${detail !== undefined ? ` → ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
  }
}

class Client {
  cookie = '';
  async req<T = any>(method: string, path: string, body?: unknown, expect?: number | number[]): Promise<{ status: number; data: T }> {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(this.cookie ? { Cookie: this.cookie } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const setCookie = res.headers.getSetCookie?.() ?? [];
    for (const c of setCookie) {
      const pair = c.split(';')[0];
      if (pair.startsWith('nexora_session=')) this.cookie = pair.endsWith('=') ? '' : pair;
    }
    const text = await res.text();
    let data: any = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    const allowed = expect === undefined ? [200, 201] : Array.isArray(expect) ? expect : [expect];
    if (!allowed.includes(res.status)) {
      throw new Error(`${method} ${path} expected ${allowed.join('/')} but got ${res.status}: ${text.slice(0, 240)}`);
    }
    return { status: res.status, data };
  }
  get<T = any>(path: string, expect?: number | number[]) { return this.req<T>('GET', path, undefined, expect); }
  post<T = any>(path: string, body?: unknown, expect?: number | number[]) { return this.req<T>('POST', path, body ?? {}, expect); }
  patch<T = any>(path: string, body?: unknown, expect?: number | number[]) { return this.req<T>('PATCH', path, body ?? {}, expect); }
  delete<T = any>(path: string, expect?: number | number[]) { return this.req<T>('DELETE', path, undefined, expect); }
}

const stamp = Date.now().toString(36);
const emailA = `smoke.a.${stamp}@nexora.example`;
const emailB = `smoke.b.${stamp}@nexora.example`;
const password = 'NexoraSmoke!2026';
const anon = new Client();
const userA = new Client();
const userB = new Client();
const admin = new Client();

async function section(title: string, fn: () => Promise<void>) {
  console.log(`\n▸ ${title}`);
  try { await fn(); } catch (err) {
    failed += 1;
    failures.push(`${title}: ${(err as Error).message}`);
    console.log(`  FAIL  ${title} threw: ${(err as Error).message}`);
  }
}

async function main() {
  console.log(`NEXORA smoke test → ${BASE}`);
  let eventSlug = '';
  let eventId = 0;
  let seatIds: number[] = [];
  let bookingId = 0;
  let accessToken = '';
  let reference = '';
  let ticketCode = '';
  let ticketQr = '';
  const secondEventSlug = 'liverpool-vs-arsenal';

  await section('Public catalogue', async () => {
    const health = await anon.get('/api/health');
    check('health responds ok', health.data?.ok === true);
    const home = await anon.get('/api/home');
    check('home returns events', Array.isArray(home.data.events) && home.data.events.length >= 10, home.data?.stats);
    check('home returns 3 stadiums', home.data.stadiums?.length === 3);
    check('all prices are whole euros', home.data.events.every((e: any) => e.priceFromCents % 100 === 0 && e.priceToCents % 100 === 0));
    const list = await anon.get('/api/events?competition=1');
    check('events filter by competition', Array.isArray(list.data.events) && list.data.events.length > 0 && list.data.events.every((e: any) => e.competition.id === 1));
    const search = await anon.get('/api/events?q=arsenal');
    check('events search works', search.data.events.length > 0);
    const detail = await anon.get('/api/events/arsenal-vs-manchester-city');
    eventSlug = detail.data.event.slug;
    eventId = detail.data.event.id;
    check('event detail has sections', detail.data.event.sections?.length === 64, detail.data.event.sections?.length);
    check('event availability reflects capacity', detail.data.event.capacity === 20272);
    const lay = await anon.get(`/api/events/${eventId}/layout`);
    check('layout returns all seats', Array.isArray(lay.data.seats) && lay.data.seats.length === 20272, lay.data.seats?.length);
    check('layout has layoutConfig', Boolean(lay.data.layoutConfig?.tiers));
    check('layout has 64 sections', lay.data.sections?.length === 64);
    check('layout event is linked', lay.data.event?.id === eventId);
    const available = lay.data.seats.filter((s: any[]) => s[8] === 0).slice(0, 4).map((s: any[]) => s[0] as number);
    seatIds = available;
    check('layout exposes available seats', seatIds.length >= 4);
    const stadium = await anon.get('/api/stadiums/nexora-arena');
    check('stadium lookup works', stadium.data.stadium?.slug === 'nexora-arena');
    const newsletter = await anon.post('/api/newsletter', { email: `smoke.news.${stamp}@nexora.example` }, 201);
    check('newsletter subscribes', newsletter.data.ok === true);
    await anon.post('/api/newsletter', { email: 'not-an-email' }, 400);
    check('newsletter validates email', true);
    await anon.get('/api/does-not-exist', 404);
    check('unknown API route gives 404', true);
  });

  await section('Authentication & roles', async () => {
    await userA.post('/api/auth/register', { name: 'Ava Smoke', email: emailA, password }, 201);
    check('register creates user', Boolean(userA.cookie), 'no session cookie');
    const me = await userA.get('/api/auth/me');
    check('session is active', me.data.user?.email === emailA && me.data.user?.role === 'user');
    await userA.patch('/api/auth/me', { name: 'Ava Smoke', phone: '+31 6 1234 5678' });
    const me2 = await userA.get('/api/auth/me');
    check('profile update persists', me2.data.user?.phone === '+31 6 1234 5678');
    await anon.post('/api/auth/register', { name: 'Ava Again', email: emailA, password }, 409);
    check('duplicate email rejected', true);
    await anon.post('/api/auth/login', { email: emailA, password: 'wrong-password-1' }, 401);
    check('wrong password rejected', true);
    await userB.post('/api/auth/register', { name: 'Ben Smoke', email: emailB, password }, 201);
    await userB.post('/api/auth/logout');
    await userB.get('/api/auth/me');
    check('logout clears session', userB.cookie === '');
    // password reset journey for user B
    await userB.post('/api/auth/forgot-password', { email: emailB });
    // In dev the reset URL is returned. Fetch forgot again with a fresh client to capture devResetUrl.
    const forgot = await anon.post('/api/auth/forgot-password', { email: emailB });
    check('forgot password returns dev reset link in dev', typeof forgot.data.devResetUrl === 'string', forgot.data);
    if (typeof forgot.data.devResetUrl === 'string') {
      const token = new URL(forgot.data.devResetUrl).searchParams.get('token') ?? '';
      await anon.post('/api/auth/reset-password', { token, password: 'NexoraSmoke!2027' });
      check('password reset succeeds', true);
      await userB.post('/api/auth/login', { email: emailB, password: 'NexoraSmoke!2027' });
      check('login with new password works', Boolean(userB.cookie));
      // restore original password for the rest of the test
      const forgot2 = await anon.post('/api/auth/forgot-password', { email: emailB });
      const token2 = new URL(forgot2.data.devResetUrl).searchParams.get('token') ?? '';
      await anon.post('/api/auth/reset-password', { token: token2, password });
      await userB.post('/api/auth/login', { email: emailB, password });
    }
    // non-admin access
    await userA.get('/api/admin/stats', 403);
    check('regular user blocked from admin API', true);
    await admin.post('/api/auth/login', { email: process.env.SEED_ADMIN_EMAIL || 'admin@nexora.example', password: process.env.SEED_ADMIN_PASSWORD || 'NexoraAdmin!2026' });
    const adminMe = await admin.get('/api/auth/me');
    check('admin login works', adminMe.data.user?.role === 'admin');
  });

  await section('Booking, conflict protection & demo payment', async () => {
    await anon.post('/api/bookings', { eventId, seatIds: seatIds.slice(0, 2) }, 401);
    check('anonymous booking rejected', true);

    const created = await userA.post('/api/bookings', { eventId, seatIds: seatIds.slice(0, 2) }, 201);
    const booking = created.data.booking;
    bookingId = booking.id;
    reference = booking.reference;
    check('booking created as pending', booking.status === 'pending' && booking.reference?.startsWith('NXR-'));
    check('booking has 2 seats and correct total', booking.seats?.length === 2 && booking.totalCents === booking.seats.reduce((s: number, x: any) => s + x.priceCents, 0), booking);
    check('booking has payment record', booking.payment?.provider === 'demo' && booking.payment?.status === 'pending');

    // double booking by second user AND by same user
    const conflict = await userB.post('/api/bookings', { eventId, seatIds: seatIds.slice(0, 2) }, 409);
    check('second user cannot book held seats', conflict.status === 409);
    await userA.post('/api/bookings', { eventId, seatIds: [seatIds[0]] }, 409);
    check('same user cannot double-book a held seat', true);

    // layout now shows those seats as reserved
    const layAfterHold = await anon.get(`/api/events/${eventId}/layout`);
    const byId = new Map<number, any[]>(layAfterHold.data.seats.map((s: any[]) => [s[0], s]));
    check('held seats show as reserved in stadium layout', byId.get(seatIds[0])?.[8] === 1 && byId.get(seatIds[1])?.[8] === 1);

    // other user cannot see or pay it
    await userB.get(`/api/bookings/${bookingId}`, 403);
    await userB.post(`/api/bookings/${bookingId}/pay`, {}, 403);
    check('booking is private to its owner', true);

    // demo pay
    const pay = await userA.post(`/api/bookings/${bookingId}/pay`);
    check('demo payment confirms booking', pay.data.status === 'confirmed' && pay.data.booking?.status === 'confirmed', pay.data);
    check('demo payment is marked demo_paid (never a real charge)', pay.data.booking?.payment?.status === 'demo_paid' && pay.data.booking?.payment?.provider === 'demo');
    check('two tickets issued', pay.data.booking?.tickets?.length === 2);
    const ticket = pay.data.booking.tickets[0];
    ticketCode = ticket.ticketCode;
    ticketQr = ticket.qrDataUrl;
    check('ticket has unique code', typeof ticketCode === 'string' && ticketCode.startsWith('NXT-'));
    check('ticket has QR data URL', typeof ticketQr === 'string' && ticketQr.startsWith('data:image/png;base64,'));
    check('ticket has seat, section and event info', Boolean(ticket.sectionCode && ticket.row && ticket.number && ticket.eventTitle && ticket.stadiumName));

    // paying again is idempotent
    const payAgain = await userA.post(`/api/bookings/${bookingId}/pay`);
    check('repeat pay is idempotent', payAgain.data.status === 'confirmed' && payAgain.data.booking?.tickets?.length === 2);
    await userA.post(`/api/bookings/${bookingId}/cancel`, {}, 409);
    check('paid booking cannot be self-cancelled online', true);
    await userA.post('/api/bookings', { eventId, seatIds: [seatIds[2], seatIds[3], seatIds[2]] }, 201).then(async (r) => {
      check('duplicate seat ids are de-duplicated', r.data.booking.seats.length === 2);
      await userA.post(`/api/bookings/${r.data.booking.id}/cancel`);
      check('pending booking can be cancelled', true);
      const lay3 = await anon.get(`/api/events/${eventId}/layout`);
      const m3 = new Map<number, any[]>(lay3.data.seats.map((s: any[]) => [s[0], s]));
      check('cancelled hold releases seats', m3.get(seatIds[2])?.[8] === 0 && m3.get(seatIds[3])?.[8] === 0);
    });
    await userA.post('/api/bookings', { eventId, seatIds: [] }, 400);
    await userA.post('/api/bookings', { eventId, seatIds: seatIds.slice(0, 5).concat([99999999]) }, 400);
    await userA.post('/api/bookings', { eventId: 2, seatIds: seatIds.slice(0, 1) }, 400);
    check('invalid bookings are rejected', true);
  });

  await section('Account overview, tickets & verification', async () => {
    const overview = await userA.get('/api/me/overview');
    check('account overview lists booking', overview.data.bookings?.some((b: any) => b.id === bookingId));
    check('account overview includes tickets', overview.data.tickets?.length === 2 && overview.data.stats?.tickets === 2);
    const tickets = await userA.get('/api/me/tickets');
    check('tickets endpoint returns tickets with QR', tickets.data.tickets?.length === 2 && tickets.data.tickets.every((t: any) => t.qrDataUrl?.startsWith('data:image/png')));
    const verify = await anon.get(`/api/tickets/${ticketCode}/verify`);
    check('ticket verification returns valid', verify.data.valid === true && verify.data.event === 'Arsenal vs Manchester City', verify.data);
    const bogus = await anon.get('/api/tickets/NXT-NOPE/verify');
    check('invalid ticket is rejected', bogus.data.valid === false);
  });

  await section('Admin dashboard & CMS', async () => {
    const stats = await admin.get('/api/admin/stats');
    check('admin stats load', typeof stats.data.stats?.revenueCents === 'number' && stats.data.stats.demoPayments > 0);
    check('admin stats include sales by event', stats.data.salesByEvent?.length > 0);
    const bookings = await admin.get('/api/admin/bookings?status=confirmed');
    const mine = bookings.data.bookings?.find((b: any) => b.id === bookingId);
    check('admin sees confirmed booking', Boolean(mine) && mine.seatCount === 2);
    const search = await admin.get(`/api/admin/bookings?q=${encodeURIComponent(reference)}`);
    check('admin booking search works', search.data.bookings?.some((b: any) => b.id === bookingId));
    const txs = await admin.get('/api/admin/transactions');
    check('admin transactions include demo payment', txs.data.transactions?.some((t: any) => t.bookingId === bookingId && t.status === 'demo_paid'));
    const usersRes = await admin.get('/api/admin/users');
    check('admin users list includes new user', usersRes.data.users?.some((u: any) => u.email === emailA));

    // teams CRUD + constraint
    const team = await admin.post('/api/admin/teams', { name: `Smoke FC ${stamp}`, shortName: 'SMK', city: 'Testville', primaryColor: '#C8FF3D', secondaryColor: '#050706' }, 201);
    const teamId = team.data.team.id;
    await admin.patch(`/api/admin/teams/${teamId}`, { name: `Smoke FC ${stamp}`, shortName: 'SM2', city: 'Testville', primaryColor: '#C8FF3D', secondaryColor: '#050706' });
    const teams = await admin.get('/api/admin/teams');
    check('team create/update works', teams.data.teams?.some((t: any) => t.id === teamId && t.shortName === 'SM2'));
    await admin.delete(`/api/admin/teams/${teamId}`);
    check('unused team can be deleted', true);
    await admin.delete('/api/admin/teams/1', 409);
    check('team in use is protected from deletion', true);

    // competition CRUD
    const comp = await admin.post('/api/admin/competitions', { name: `Smoke Cup ${stamp}`, shortName: 'SMKC', country: 'Testland', color: '#C8FF3D' }, 201);
    const compId = comp.data.competition.id;
    await admin.patch(`/api/admin/competitions/${compId}`, { name: `Smoke Cup ${stamp}`, shortName: 'SMK2', country: 'Testland', color: '#FFFFFF' });
    await admin.delete(`/api/admin/competitions/${compId}`);
    check('competition CRUD works', true);

    // event CRUD (use existing teams/stadium)
    const st = await admin.get('/api/admin/stadiums');
    const stadiumId = st.data.stadiums[0].id;
    const kickoff = new Date(Date.now() + 14 * 86400000).toISOString();
    const ev = await admin.post('/api/admin/events', {
      title: `Smoke Match ${stamp}`, sport: 'Football', competitionId: 1, homeTeamId: 1, awayTeamId: 2,
      stadiumId, kickoffAt: kickoff, status: 'on_sale', priceFactor: 110, featured: false, description: 'Created by smoke test.',
    }, 201);
    const newEventId = ev.data.event.id;
    check('admin can create an event', newEventId > 0);
    const badTeams = await admin.post('/api/admin/events', {
      title: `Bad Match ${stamp}`, sport: 'Football', competitionId: 1, homeTeamId: 1, awayTeamId: 1,
      stadiumId, kickoffAt: kickoff, status: 'on_sale', priceFactor: 100, featured: false, description: '',
    }, 400);
    check('event home/away validation works', badTeams.status === 400);
    const patched = await admin.patch(`/api/admin/events/${newEventId}`, {
      title: `Smoke Match ${stamp}`, sport: 'Football', competitionId: 1, homeTeamId: 1, awayTeamId: 2,
      stadiumId, kickoffAt: kickoff, status: 'completed', priceFactor: 120, featured: false, description: 'Updated.',
    });
    check('admin can update an event', patched.data.event?.status === 'completed' && patched.data.event?.priceFactor === 120);
    await admin.delete(`/api/admin/events/${newEventId}`);
    check('unbooked event can be deleted', true);
    await admin.delete(`/api/admin/events/${eventId}`, 409);
    check('event with bookings is protected from deletion', true);

    // seating management
    const secs = await admin.get(`/api/admin/stadiums/${stadiumId}/sections?eventId=${eventId}`);
    const sec = secs.data.sections?.[0];
    check('seating overview lists sections with availability', secs.data.sections?.length === 64 && typeof sec?.available === 'number');
    const originalPrice = sec.priceCents;
    const originalCategory = sec.category;
    await admin.patch(`/api/admin/sections/${sec.id}`, { category: 'vip', priceCents: 12300 });
    const layPriced = await anon.get(`/api/events/${eventId}/layout`);
    const secAfter = layPriced.data.sections?.find((s: any) => s.id === sec.id);
    check('section price/category update appears in 3D layout', secAfter?.priceCents === Math.round(12300 * 1.25 / 100) * 100 && secAfter?.category === 'vip', { got: secAfter?.priceCents, category: secAfter?.category });
    await admin.patch(`/api/admin/sections/${sec.id}`, { category: originalCategory, priceCents: originalPrice });

    const seatsRes = await admin.get(`/api/admin/sections/${sec.id}/seats?eventId=${eventId}`);
    const freeSeat = seatsRes.data.seats?.find((s: any) => s.state === 0);
    check('seat inspector lists seats', seatsRes.data.seats?.length > 0 && Boolean(freeSeat));
    await admin.patch(`/api/admin/seats/${freeSeat.id}`, { status: 'blocked' });
    const layBlocked = await anon.get(`/api/events/${eventId}/layout`);
    const blockedSeat = layBlocked.data.seats.find((s: any[]) => s[0] === freeSeat.id);
    check('blocked seat becomes unavailable in 3D layout', blockedSeat?.[8] === 2);
    await userB.post('/api/bookings', { eventId, seatIds: [freeSeat.id] }, 409);
    check('blocked seat cannot be booked', true);
    await admin.patch(`/api/admin/seats/${freeSeat.id}`, { status: 'active' });
    const heldSeat = seatIds[0];
    await admin.patch(`/api/admin/seats/${heldSeat}`, { status: 'blocked' }, 409);
    check('sold seat cannot be blocked', true);

    // role management
    const target = usersRes.data.users.find((u: any) => u.email === emailB);
    await admin.patch(`/api/admin/users/${target.id}`, { role: 'admin' });
    const promo = await admin.get('/api/admin/users');
    check('admin can promote a user', promo.data.users.find((u: any) => u.id === target.id)?.role === 'admin');
    await admin.patch(`/api/admin/users/${target.id}`, { role: 'user' });

    // stadium CRUD (create compact stadium, then delete since unused) — takes a few seconds
    const newStadium = await admin.post('/api/admin/stadiums', {
      name: `Smoke Ground ${stamp}`, city: 'Test City', country: 'Testland', description: 'Temporary stadium for smoke test.',
      accent: '#C8FF3D', template: 'compact',
    }, 201);
    const newStadiumId = newStadium.data.stadium.id;
    check('admin can create a stadium with generated seating', newStadium.data.stadium.capacity > 10000, newStadium.data.stadium.capacity);
    const stSecs = await admin.get(`/api/admin/stadiums/${newStadiumId}/sections`);
    check('new stadium has sections and seats', stSecs.data.sections?.length === 54 && stSecs.data.sections.every((s: any) => s.total > 0));
    await admin.delete(`/api/admin/stadiums/${newStadiumId}`);
    check('unused stadium can be deleted', true);

    // admin cancels booking → refund + release
    await admin.patch(`/api/admin/bookings/${bookingId}`, { status: 'cancelled' });
    const layCancelled = await anon.get(`/api/events/${eventId}/layout`);
    const mapC = new Map<number, any[]>(layCancelled.data.seats.map((s: any[]) => [s[0], s]));
    check('admin cancellation releases seats for resale', mapC.get(seatIds[0])?.[8] === 0 && mapC.get(seatIds[1])?.[8] === 0);
    const adminBooking = await admin.get(`/api/admin/bookings/${bookingId}`);
    check('admin-cancelled booking is marked cancelled/refunded', adminBooking.data.booking.status === 'cancelled' && adminBooking.data.booking.payment?.status === 'refunded');
  });

  await section('Filters, stadium extras & security', async () => {
    const evs = await anon.get('/api/events');
    check('catalogue has upcoming matches', evs.data.events.length >= 10, evs.data.events.length);
    const dateFiltered = await anon.get(`/api/events?from=${encodeURIComponent(new Date().toISOString())}&to=${encodeURIComponent(new Date(Date.now() + 7 * 86400000).toISOString())}`);
    check('date filter returns subset', dateFiltered.data.events.length <= evs.data.events.length);
    const seatFilter = await anon.get('/api/events?stadium=1');
    check('stadium filter works', seatFilter.data.events.every((e: any) => e.stadium.id === 1));
    await userA.post('/api/admin/stats', {}, 403);
    await admin.get('/api/auth/me');
    const stripeWebhook = await anon.post('/api/payments/webhook', { hello: 'world' }, 400);
    check('unconfigured Stripe webhook is rejected safely', stripeWebhook.status === 400);
    const path = await anon.get('/api/events/does-not-exist', 404);
    check('unknown event returns 404', path.status === 404);
    // second event availability independent from first
    const ev2 = await anon.get(`/api/events/${secondEventSlug}`);
    check('second event has its own seating', ev2.data.event.stadium.slug === 'lumen-park' && ev2.data.event.sections.length === 54, { slug: ev2.data.event.stadium.slug, sections: ev2.data.event.sections.length });
  });

  console.log(`\n${'─'.repeat(52)}`);
  console.log(`Smoke result: ${passed} passed, ${failed} failed`);
  if (failures.length) {
    console.log('Failures:');
    for (const f of failures) console.log(` - ${f}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('\nSmoke test crashed:', err);
  process.exitCode = 1;
});
