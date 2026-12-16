# NEXORA — THE NEXT DIMENSION OF SPORTS

NEXORA is a full-stack SportsTech ticketing platform that turns matchday into an interactive 3D stadium experience. Fans explore a real, database-driven stadium in WebGL, pick their exact seat from a pitch-side camera view, reserve it with a 30-minute database lock, pay, and receive QR-code digital tickets. Administrators run the whole network from a dark control-room dashboard.

**Stack:** React 19 + TypeScript + Vite 7 + Tailwind CSS v4 + Three.js / React Three Fiber / Drei on the front end; Node.js + Express 5 + Drizzle ORM + **PGlite** (embedded PostgreSQL in WASM) on the back end.

---

## Highlights

- **Interactive 3D stadium** — a full procedural football bowl with real pitch, goals, stands, roof, facade fins, floodlights, LED boards, big screens and up to **20,272 individually rendered seats per venue** in a single instanced draw call.
- **Camera system** — orbit / zoom / pan, four cinematic presets (*Overview, Aerial, Inside, Pitchside*), click any section to fly to a spectator-eye view of the pitch, plus aerial ↔ close-up transitions.
- **Live seating** — three tiers (Lower bowl, Club level, Upper deck), Standard / Premium / VIP colours, section identifiers and prices. Every seat's state comes from the database: available, reserved/sold, or blocked by the venue.
- **Seat-level picker** — choose specific row and seat numbers inside 3D, see the view from your seats, hold up to 8 seats, sign in without losing your selection and continue to checkout.
- **Double-booking protection** — bookings run in a database transaction with a unique `(event_id, seat_id)` constraint; two fans cannot buy the same seat, and pending holds expire after 30 minutes.
- **Digital tickets** — unique ticket codes, real QR codes, section/row/seat, match and venue details in the user dashboard and on the confirmation page.
- **Payments** — Stripe Checkout (test or live) when `STRIPE_SECRET_KEY` is set; otherwise a clearly labelled **demo payment mode** (`demo_paid`) that never charges a card and always says so.
- **Two dashboards** — fan account (overview, tickets, QR modal, bookings, profile, password) and admin control room (stats, events, teams, competitions, stadiums, sections/pricing, individual seats, bookings, users, transactions).
- **Responsive & accessible** — desktop, tablet and mobile layouts; lazy-loaded 3D bundle with lower-quality mobile settings; automatic 2D SVG stadium fallback when WebGL is unavailable.

---

## Quick start

Requirements: **Node.js 20+** and npm. No database server is needed — PGlite stores data in a local folder.

### macOS, Linux, or Git Bash

```bash
npm install
cp .env.example .env        # optional locally; defaults work out of the box
npm run dev                 # API on :4000 + Vite on :5173
```

### Windows PowerShell

```powershell
npm install
Copy-Item .env.example .env  # optional locally; defaults work out of the box
npm run dev                  # API on :4000 + Vite on :5173
```

Open **http://127.0.0.1:5173**.

On first start the server creates the schema and seeds the database automatically when it is empty. To rebuild the demo database from scratch:

```bash
npm run db:reset            # truncates and re-seeds (takes ~30 s)
```

> Stop any running dev/production server before `npm run db:reset` or `npm run db:seed` — PGlite locks its data folder while the server is open.

---

## Main application flows

- **Explore matches**: browse fixtures by competition, stadium, sport, date, and search terms.
- **Explore a venue**: open a stadium's procedural 3D bowl and inspect seats, tiers, sections, and live availability.
- **Choose seats**: select up to eight available seats in 3D or from the row-and-seat picker.
- **Complete booking**: reserve seats for 30 minutes, sign in or register, and use demo or Stripe Checkout.
- **Manage tickets**: view, verify, and display QR tickets from the fan account dashboard.
- **Run the platform**: use the admin control room to manage teams, competitions, events, venues, seats, bookings, users, and transactions.

### Demo accounts (local seed only)

| Role | Email | Password |
| --- | --- | --- |
| Administrator | `admin@nexora.example` | `NexoraAdmin!2026` |
| Fan | `fan@nexora.example` | `NexoraFan!2026` |
| Extra fans | `alex@…`, `sofia@…`, `liam@…`, `amara@…`, `noah@nexora.example` | `NexoraFan!2026` |

Seed values are controlled by `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_USER_EMAIL` and `SEED_USER_PASSWORD`. Change them before seeding any non-local environment. The seed also creates background season-member accounts (`member001@…`–`member090@…`) so bulk demo bookings do not flood the named demo fans' wallets; those accounts are not intended for sign-in.

The login screen has “Fan account” and “Admin account” buttons that pre-fill the demo email only. Nothing secret is exposed by the API.

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the API (`tsx watch server/index.ts`) and Vite dev server together. |
| `npm run dev:api` / `npm run dev:web` | Runs only the API on :4000 / only Vite on :5173. |
| `npm run build` | Type-checks and compiles the server to `dist-server/`, builds the client to `dist/`. |
| `npm start` | Runs the compiled production server (`dist-server/server/index.js`), serving the API and the built SPA on one port. |
| `npm run typecheck` | Type-checks client and server with `tsc --noEmit`. |
| `npm run db:seed` | Seeds only if the database has no users. |
| `npm run db:reset` | Truncates and re-seeds all demo data. |
| `npm run smoke` | Runs the API journey test (`server/smoke.ts`) against a running server (default `http://127.0.0.1:4000`; override with `SMOKE_URL`). It creates a few test users/bookings. |

---

## Environment variables

Copy `.env.example` to `.env`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4000` | API/production server port. |
| `NODE_ENV` | `development` | Set `production` for deployments. |
| `APP_URL` | `http://127.0.0.1:5173` | Public app URL. Used for Stripe redirect URLs, password-reset links, and the secure-cookie flag (cookies are `Secure` when this starts with `https://`). In production using `npm start`, set it to the public origin, e.g. `https://nexora.example`. |
| `PGLITE_DATA_DIR` | `server/data/nexora` | Embedded PostgreSQL data folder. |
| `STRIPE_SECRET_KEY` | empty | Enables Stripe Checkout. Use an `sk_test_…` key for Stripe test mode. Empty = demo payment mode. |
| `STRIPE_WEBHOOK_SECRET` | empty | Signing secret for `POST /api/payments/webhook`. |
| `RESEND_API_KEY` | empty | Optional password-reset email delivery through Resend. |
| `EMAIL_FROM` | `NEXORA <onboarding@resend.dev>` | Sender for Reset emails. |
| `SEED_*` | demo values | Credentials for the seeded admin/fan accounts. |

---

## Payments

### Demo mode (default)

When `STRIPE_SECRET_KEY` is empty:

- `POST /api/bookings/:id/pay` confirms the booking immediately and records a payment with `provider = 'demo'`, `status = 'demo_paid'`.
- Checkout clearly labels this as a demo: no card form, no charge, no card details stored. Tickets and QR codes are real database records.
- The admin dashboard and transactions tab show demo totals separately and repeat that they are not real money.

### Stripe Checkout

Set `STRIPE_SECRET_KEY` (use a test key first) and `STRIPE_WEBHOOK_SECRET`:

```bash
# forward Stripe events to your local server
stripe listen --forward-to http://127.0.0.1:4000/api/payments/webhook
```

Flow: `POST /api/bookings/:id/pay` creates a Checkout Session with the booking ID in metadata and returns `{ status: 'redirect', checkoutUrl }`. The hold is extended to match the session expiry. On success Stripe calls the webhook (`checkout.session.completed` with `payment_status = 'paid'`), which calls `confirmStripePayment` exactly once and issues tickets. Returning to `/checkout/:id?paid=1` also syncs the session server-side in case the webhook is delayed. Test card: `4242 4242 4242 4242`, any future expiry and CVC.

Set `APP_URL` to the public origin so Stripe redirects back correctly. Webhook signature verification uses the raw request body and fails closed when the secret is missing.

---

## The 3D stadium and how it connects to data

- `shared/layout.ts` procedurally defines the three stadium bowls (section geometry, rows, every seat's world position and rotation, category and base price) and exports `eventPrice()`.
- Section and seat rows are written to the database by the seed (and when an admin creates a stadium). Live state is never hardcoded:
  - `GET /api/events/:id/layout` returns `layoutConfig`, all sections with live availability, and a compact `seats` array `[id, sectionIndex, row, number, x, y, z, rotation, state, priceCents]`.
  - `state` = `0` available, `1` reserved or sold (row exists in `booking_seats` for that event), `2` blocked by the venue.
- `src/stadium/SeatInstances.tsx` renders every seat with one `InstancedMesh`; clicking a section animates the camera to a pitch-view camera goal (`src/stadium/camera.ts`) and opens the row/seat picker filtered to that section. Hovering or selecting seats in 3D and in the picker stay in sync.
- Roof, facade fins, floodlights, goals, pitch lines, LED boards, screens, crowd textures, typography signage and sky are generated procedurally in `src/stadium/StadiumScene.tsx`, `textures.ts` and `stadiumGeometry.ts`. No external HDR/GLB downloads are required.
- `StadiumCanvas.tsx` lazy-loads Three.js/R3F, lowers shadow/DPR quality on mobile, and is wrapped in `SceneErrorBoundary`. `FallbackStadium2D.tsx` detects WebGL failure and offers an SVG section picker with the same live availability so booking still works without WebGL.
- Stadium card imagery is generated vector art (`StadiumPoster.tsx`). The `image` field on stadiums is stored for future media use only.

Seeded venues: **NEXORA Arena** (London, 20,272 seats / 64 sections), **Lumen Park** (Manchester, 15,734 / 54), **Estadio Prisma** (Madrid, 13,728 / 48) — **49,734 seats** across 12 upcoming fixtures. A fresh seed also creates several thousand confirmed demo bookings (roughly 8% of seat inventory) so availability, admin charts and transactions are realistic out of the box.

---

## Architecture

```
shared/              Types, formatting, procedural stadium layout + pricing
server/
  index.ts           Express app, security middleware, webhook, static dist, startup
  db/                Drizzle schema + PGlite connection and DDL
  seed.ts            Demo data: users, teams, competitions, stadiums, seats, events, bookings, tickets
  lib/               Auth/session helpers, HttpError, validation, utilities
  routes/            auth, public, bookings (+ account), admin
  services/          events/catalogue/layout, bookings/payments/tickets, Stripe
  smoke.ts           End-to-end API journey checks (86 assertions)
src/
  App.tsx, main.tsx  Routes, guards, providers
  pages/             Home, Events, Event detail, Stadium 3D, Auth, Checkout, Account, NotFound
  pages/admin/       AdminPage shell + Overview, Events, Catalog, Stadiums/Seating, Bookings/Users/Transactions tabs
  stadium/           3D scene, instancing, camera rig, textures, geometry, 2D fallback
  components/        Layout, brand marks, UI primitives (Modal, Feedback), error boundary
  lib/               API client, auth context, WebGL detection
```

### Database entities

`users`, `sessions`, `password_reset_tokens`, `teams`, `competitions`, `stadiums`, `stadium_sections`, `seats`, `events`, `bookings`, `booking_seats`, `payments`, `tickets`, `newsletter_subscribers`. Relationships and constraints are defined in `server/db/schema.ts` and mirrored in the raw DDL in `server/db/index.ts`: unique emails/slugs/references/ticket codes, unique `(event_id, seat_id)` on `booking_seats`, cascading deletes for dependent rows, and indexes on booking/user/event/expiry lookups.

### API (all JSON, cookie session `nexora_session`, HttpOnly + SameSite=Lax)

- **Public:** `GET /api/health`, `GET /api/home`, `GET /api/events?competition=&stadium=&sport=&q=&featured=&from=&to=&includePast=&limit=`, `GET /api/events/:slug`, `GET /api/events/:id/layout`, `GET /api/stadiums`, `GET /api/stadiums/:slug`, `GET /api/competitions`, `GET /api/tickets/:code/verify`, `POST /api/newsletter`.
- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/me`, `POST /api/auth/change-password`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`.
- **Bookings (signed in):** `POST /api/bookings` `{ eventId, seatIds[] }`, `GET /api/bookings/:id`, `POST /api/bookings/:id/pay`, `POST /api/bookings/:id/cancel`. `GET /api/me/overview`, `GET /api/me/tickets`.
- **Admin (role `admin`):** `GET /api/admin/stats`; CRUD under `/api/admin/teams`, `/api/admin/competitions`, `/api/admin/events`, `/api/admin/stadiums`; `GET /api/admin/stadiums/:id/sections?eventId=`, `PATCH /api/admin/sections/:id`, `GET /api/admin/sections/:id/seats?eventId=`, `PATCH /api/admin/seats/:id`; `GET /api/admin/bookings`, `GET/PATCH /api/admin/bookings/:id` (admin cancel → refund + release seats); `GET /api/admin/users`, `PATCH /api/admin/users/:id`; `GET /api/admin/transactions`.
- **Stripe webhook:** `POST /api/payments/webhook`.

### Security notes

- Passwords hashed with bcrypt (cost 11 for user-created accounts), password reset tokens and session tokens stored only as SHA-256 hashes, reset tokens single-use and 30-minute expiry, session rotation on login, other sessions revoked on password change.
- Auth rate limiter (Express rate-limit), Zod validation on every mutating route, helmet headers, 200 KB JSON limit, admin router guarded server-side, booking ownership checks, parameterised Drizzle queries.
- Paid bookings cannot be self-cancelled online; only an admin can cancel a confirmed booking (marks payment refunded and releases seats). Paid tickets are invalidated on cancellation.
- Forgot-password: if `RESEND_API_KEY` is configured, the link is emailed; otherwise the link is returned as `devResetUrl` only when `NODE_ENV !== 'production'`, and only written to the server log in production.

---

## Testing & verification

```bash
npm run typecheck
npm run build
npm run dev:api        # in another terminal
npm run smoke          # 86 API assertions against the running server
```

`server/smoke.ts` covers catalogue/filters/layout, registration/login/logout/password reset, booking ownership, double-booking conflict (same user and second user), held/reserved seat state, demo payment, tickets/QR/verification, cancellation and seat release, admin stats, all CMS CRUD paths and referential protections, section pricing propagation to 3D layout, seat blocking/unblocking, role promotion, and Stripe webhook fail-closed behaviour.

Manual/browser checks done during delivery (Chromium-based preview at 390 × 844 mobile viewport and desktop layout measurements):

- Homepage, event listing/detail, login/register/reset screens, stadium 3D explore page.
- Clicked a 3D section (animated pitch-side view of the goal), selected two seats, signed in, confirmed selection was restored, reserved seats, completed demo payment, saw confirmation and QR tickets, account ticket list and QR modal.
- Admin guard and admin overview; all nine admin tabs render live data.
- Forced WebGL failure (`canvas.getContext('webgl')` returning `null`): the interactive 2D SVG stadium map rendered with live section availability and the booking panel stayed usable.
- Production build (`npm start`) served the SPA, deep links, static assets and API on one port.
- Not verified in a real browser: Safari/Firefox, physical touch devices, screen readers, real Stripe test-mode checkout (no Stripe keys were provided), actual email delivery through Resend. The Stripe code path is implemented and the unconfigured webhook path is tested.

---

## Deployment

1. Set environment variables on the host (do not ship `.env` in version control). Use strong, unique `SEED_*` credentials; `NODE_ENV=production`; `APP_URL=https://your-domain`; a persistent disk path for `PGLITE_DATA_DIR`.
2. Install and build:
   ```bash
   npm ci
   npm run build
   NODE_ENV=production npm start
   ```
   `npm start` serves `/api/*` and the built SPA from `dist/` with history fallback on `PORT` (default `4000`). Put Nginx/Caddy or a platform load balancer in front for TLS. Cookies become `Secure` automatically when `APP_URL` is HTTPS.
3. **Persistence:** mount `PGLITE_DATA_DIR` on a persistent volume. PGlite is an embedded single-writer database — run **one** app instance, not a horizontally scaled fleet or serverless functions with ephemeral disks. For multi-instance production scale, point Drizzle at a managed PostgreSQL server and replace the PGlite client in `server/db/index.ts` (the schema and queries are standard PostgreSQL).
4. **Payments:** add live/test Stripe keys and register the webhook endpoint `https://your-domain/api/payments/webhook` for `checkout.session.completed`.
5. **Password reset email:** set `RESEND_API_KEY` and a verified `EMAIL_FROM`; otherwise production only logs reset links to the server log.
6. Do not reuse the demo seed in a real production database. After first boot, sign in as the seeded admin (from your secure env values) and change or remove any demo accounts. A seed step is available via `npm run db:seed`; delete `server/data/` only if you intend to start clean.

---

## Design system

Deep black (`#050706`) and charcoal surfaces, white type, electric lime (`#C8FF3D`) accents, Space Grotesk display type, Manrope body text and IBM Plex Mono labels. Reusable CSS utilities live in `src/styles.css` (`btn`, `card`, `glass`, `input`, `field`, `eyebrow`, `chip`). All icons come from `lucide-react`; team crests and stadium posters are original generated SVG/CSS artwork.

---

*NEXORA Sports Technologies — The Next Dimension of Sports.*
