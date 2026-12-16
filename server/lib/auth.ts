import type { NextFunction, Request, Response } from 'express';
import { and, eq, gt, lt } from 'drizzle-orm';
import { db } from '../db/index.js';
import { sessions, users } from '../db/schema.js';
import type { Role, UserDto } from '../../shared/types.js';
import { HttpError, randomToken, sha256 } from './util.js';
import { appUrl } from '../services/payments.js';

export const SESSION_COOKIE = 'nexora_session';
const SESSION_DAYS = 7;

export function publicUser(u: typeof users.$inferSelect): UserDto {
  return {
    id: u.id, name: u.name, email: u.email, role: u.role as Role, phone: u.phone,
    createdAt: u.createdAt.toISOString(),
  };
}

function cookieOptions(maxAgeMs: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: appUrl().startsWith('https://'),
    path: '/',
    maxAge: maxAgeMs,
  };
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE, token, cookieOptions(SESSION_DAYS * 86400 * 1000));
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, { ...cookieOptions(0), maxAge: undefined });
}

export async function createSession(userId: number, res: Response): Promise<void> {
  const token = randomToken(32);
  const tokenHash = sha256(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86400 * 1000);
  await db.delete(sessions).where(lt(sessions.expiresAt, now));
  await db.insert(sessions).values({ tokenHash, userId, expiresAt, createdAt: now });
  setSessionCookie(res, token);
}

export async function destroyCurrentSession(req: Request): Promise<void> {
  if (req.sessionTokenHash) await db.delete(sessions).where(eq(sessions.tokenHash, req.sessionTokenHash));
}

/** Reads the session cookie and attaches the signed-in user (if any) to the request. */
export async function attachUser(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.[SESSION_COOKIE];
    if (!token || typeof token !== 'string') return next();
    const tokenHash = sha256(token);
    const rows = await db
      .select({ user: users, tokenHash: sessions.tokenHash })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())))
      .limit(1);
    if (rows[0]) {
      req.user = publicUser(rows[0].user);
      req.sessionTokenHash = rows[0].tokenHash;
    }
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) return next(new HttpError(401, 'Sign in to continue.'));
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) return next(new HttpError(401, 'Sign in to continue.'));
  if (req.user.role !== 'admin') return next(new HttpError(403, 'Administrator access is required.'));
  next();
}
