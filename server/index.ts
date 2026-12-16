import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { closeDatabase, initDatabase } from './db/index.js';
import { seedDatabase } from './seed.js';
import { HttpError } from './lib/util.js';
import { authRouter } from './routes/auth.js';
import { publicRouter } from './routes/public.js';
import { accountRouter, bookingsRouter } from './routes/bookings.js';
import { adminRouter } from './routes/admin.js';
import { confirmStripePayment } from './services/bookings.js';
import { getStripe, isStripeEnabled } from './services/payments.js';

const PORT = Number(process.env.PORT) || 4000;
const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(
  helmet({
    contentSecurityPolicy: false, // Vite dev + inline SVG data URLs; keep the other protective headers.
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);
app.use(compression());
app.use(cookieParser());
app.use(express.json({ limit: '200kb' }));

// ── Stripe webhook (must receive the raw request body) ─────────────
app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = req.headers['stripe-signature'];
  if (!isStripeEnabled() || !secret || !signature || typeof signature !== 'string') {
    res.status(400).json({ error: 'Stripe webhook is not configured.' });
    return;
  }
  let event;
  try {
    event = getStripe().webhooks.constructEvent(req.body as Buffer, signature, secret);
  } catch (err) {
    console.error('[stripe] Invalid webhook signature:', (err as Error).message);
    res.status(400).json({ error: 'Invalid signature.' });
    return;
  }
  try {
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as { id: string; payment_status?: string; metadata?: Record<string, string> | null };
      const bookingId = Number(session.metadata?.bookingId);
      if (bookingId && session.payment_status === 'paid') {
        await confirmStripePayment(bookingId, session.id);
        console.log(`[stripe] Booking ${bookingId} paid via Checkout session ${session.id}`);
      }
    }
    res.json({ received: true });
  } catch (err) {
    console.error('[stripe] Webhook handling failed:', err);
    res.status(500).json({ error: 'Webhook handling failed.' });
  }
});

// ── API routes ─────────────────────────────────────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' },
});

app.use('/api/auth', authLimiter, authRouter);
app.use('/api', publicRouter);
app.use('/api/bookings', bookingsRouter);
app.use('/api/me', accountRouter);
app.use('/api/admin', adminRouter);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

// ── Production static frontend ─────────────────────────────────────
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(
    express.static(distDir, {
      index: false,
      setHeaders(res, filePath) {
        if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
      },
    }),
  );
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    // Relative to the dist root so deployments under hidden folders (for example
    // a home directory like ~/.config/…) are served correctly too.
    res.sendFile('index.html', { root: distDir, dotfiles: 'allow' });
  });
}

// ── Error handling ────────────────────────────────────────────────
app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message, ...(err.fields ? { fields: err.fields } : {}) });
    return;
  }
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: 'Invalid JSON body.' });
    return;
  }
  console.error(`[api] ${req.method} ${req.originalUrl} failed:`, err);
  res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
});

async function start() {
  await initDatabase();
  const seeded = await seedDatabase(false);
  if (seeded) console.log('[seed] Fresh NEXORA database seeded.');
  const server = app.listen(PORT, '127.0.0.1', () => {
    console.log(`[api] NEXORA API ready at http://127.0.0.1:${PORT}`);
    console.log(`[payments] Mode: ${isStripeEnabled() ? 'Stripe Checkout (key configured)' : 'DEMO — no real charges'}`);
  });
  const shutdown = async () => {
    server.close(async () => {
      await closeDatabase().catch(() => undefined);
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('[api] Failed to start:', err);
  process.exit(1);
});
