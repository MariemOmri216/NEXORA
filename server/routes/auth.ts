import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import { passwordResetTokens, sessions, users } from '../db/schema.js';
import {
  attachUser,
  clearSessionCookie,
  createSession,
  destroyCurrentSession,
  publicUser,
  requireAuth,
} from '../lib/auth.js';
import { HttpError, randomToken, sha256 } from '../lib/util.js';
import { validate } from '../lib/validate.js';
import { revokeOtherSessions } from '../services/bookings.js';
import { appUrl } from '../services/payments.js';

export const authRouter = Router();

const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address.').max(254);
const passwordSchema = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .max(72, 'Password must be 72 characters or fewer.')
  .regex(/[A-Za-z]/, 'Include at least one letter.')
  .regex(/[0-9]/, 'Include at least one number.');
const nameSchema = z.string().trim().min(2, 'Enter your full name.').max(60, 'Name is too long.');

const registerSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});
const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, 'Enter your password.').max(200) });
const forgotSchema = z.object({ email: emailSchema });
const resetSchema = z.object({ token: z.string().min(10, 'Reset link is invalid.'), password: passwordSchema });
const updateMeSchema = z.object({
  name: nameSchema,
  phone: z.string().trim().max(30, 'Phone number is too long.').optional().nullable(),
});
const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password.').max(200),
  newPassword: passwordSchema,
});

authRouter.post('/register', async (req, res) => {
  const data = validate(registerSchema, req.body);
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, data.email)).limit(1);
  if (existing) throw new HttpError(409, 'An account with this email already exists.', { email: 'This email is already registered.' });
  const passwordHash = await bcrypt.hash(data.password, 11);
  const [created] = await db
    .insert(users)
    .values({ name: data.name, email: data.email, passwordHash, role: 'user' })
    .returning();
  await createSession(created.id, res);
  res.status(201).json({ user: publicUser(created) });
});

authRouter.post('/login', async (req, res) => {
  const data = validate(loginSchema, req.body);
  const [user] = await db.select().from(users).where(eq(users.email, data.email)).limit(1);
  const ok = user ? await bcrypt.compare(data.password, user.passwordHash) : false;
  if (!user || !ok) throw new HttpError(401, 'Invalid email or password.');
  // Rotate any previous session to prevent session fixation.
  await destroyCurrentSession(req);
  await createSession(user.id, res);
  res.json({ user: publicUser(user) });
});

authRouter.post('/logout', async (req, res) => {
  await destroyCurrentSession(req);
  clearSessionCookie(res);
  res.json({ ok: true });
});

authRouter.get('/me', attachUser, (req, res) => {
  res.json({ user: req.user ?? null });
});

authRouter.patch('/me', attachUser, requireAuth, async (req, res) => {
  const data = validate(updateMeSchema, req.body);
  const phone = data.phone && data.phone.length ? data.phone : null;
  const [updated] = await db
    .update(users)
    .set({ name: data.name, phone })
    .where(eq(users.id, req.user!.id))
    .returning();
  res.json({ user: publicUser(updated) });
});

authRouter.post('/change-password', attachUser, requireAuth, async (req, res) => {
  const data = validate(changePasswordSchema, req.body);
  const [user] = await db.select().from(users).where(eq(users.id, req.user!.id)).limit(1);
  if (!user) throw new HttpError(404, 'Account not found.');
  const ok = await bcrypt.compare(data.currentPassword, user.passwordHash);
  if (!ok) throw new HttpError(400, 'Your current password is incorrect.', { currentPassword: 'Incorrect password.' });
  if (await bcrypt.compare(data.newPassword, user.passwordHash)) {
    throw new HttpError(400, 'Choose a password that is different from your current one.', { newPassword: 'Choose a new password.' });
  }
  const passwordHash = await bcrypt.hash(data.newPassword, 11);
  await db.update(users).set({ passwordHash }).where(eq(users.id, user.id));
  await revokeOtherSessions(user.id, req.sessionTokenHash);
  res.json({ ok: true });
});

authRouter.post('/forgot-password', async (req, res) => {
  const data = validate(forgotSchema, req.body);
  const [user] = await db.select().from(users).where(eq(users.email, data.email)).limit(1);
  const generic = 'If an account exists for that email, a password reset link has been created.';
  if (!user) {
    res.json({ ok: true, message: generic });
    return;
  }
  const token = randomToken(32);
  const now = new Date();
  await db.insert(passwordResetTokens).values({
    userId: user.id, tokenHash: sha256(token), expiresAt: new Date(now.getTime() + 30 * 60_000), createdAt: now,
  });
  const resetUrl = `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`;

  const resendKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || 'NEXORA <onboarding@resend.dev>';
  if (resendKey) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from,
          to: [user.email],
          subject: 'Reset your NEXORA password',
          html: `<div style="background:#050706;color:#f5f7f2;font-family:Arial,sans-serif;padding:32px;border-radius:16px"><h1 style="letter-spacing:4px;margin:0 0 8px">NEXORA</h1><p style="color:#c8ff3d;font-size:12px;letter-spacing:2px">THE NEXT DIMENSION OF SPORTS</p><p>Use the button below to set a new password. The link expires in 30 minutes.</p><a href="${resetUrl}" style="display:inline-block;background:#c8ff3d;color:#050706;font-weight:700;padding:14px 22px;border-radius:999px;text-decoration:none">Reset password</a></div>`,
        }),
      });
      if (!r.ok) console.error('[auth] Resend email failed:', r.status, await r.text().catch(() => ''));
    } catch (err) {
      console.error('[auth] Resend request failed:', err);
    }
    res.json({ ok: true, message: generic });
    return;
  }

  // No email service is connected in local development: return the link so password recovery is testable.
  // In production without RESEND_API_KEY, the link is written to the server log instead of the response.
  console.log(`[auth] Password reset for ${user.email}: ${resetUrl}`);
  if (process.env.NODE_ENV === 'production') {
    res.json({ ok: true, message: generic });
  } else {
    res.json({
      ok: true,
      message: generic,
      devResetUrl: resetUrl,
      devNote: 'Email delivery is not configured, so the reset link is shown here for local testing.',
    });
  }
});

authRouter.post('/reset-password', async (req, res) => {
  const data = validate(resetSchema, req.body);
  const tokenHash = sha256(data.token);
  const now = new Date();
  const [row] = await db
    .select()
    .from(passwordResetTokens)
    .where(and(eq(passwordResetTokens.tokenHash, tokenHash), isNull(passwordResetTokens.usedAt), gt(passwordResetTokens.expiresAt, now)))
    .limit(1);
  if (!row) throw new HttpError(400, 'This reset link is invalid or has expired. Request a new one.');
  const passwordHash = await bcrypt.hash(data.password, 11);
  await db.transaction(async (tx) => {
    await tx.update(users).set({ passwordHash }).where(eq(users.id, row.userId));
    await tx.update(passwordResetTokens).set({ usedAt: now }).where(eq(passwordResetTokens.id, row.id));
    await tx.delete(sessions).where(eq(sessions.userId, row.userId));
  });
  clearSessionCookie(res);
  res.json({ ok: true, message: 'Password updated. Sign in with your new password.' });
});
