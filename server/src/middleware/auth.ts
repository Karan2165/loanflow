import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { config } from '../config.js';
import { getDb } from '../db/connection.js';

export type AdminRole = 'owner' | 'staff';

export interface AuthAdmin {
  id: number;
  email: string;
  name: string;
  role: AdminRole;
}

declare global {
  namespace Express {
    interface Request {
      admin?: AuthAdmin;
    }
  }
}

interface TokenPayload {
  sub: number;
  email: string;
  name: string;
  role: AdminRole;
  exp: number;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function base64UrlDecode(input: string): string {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  const normalized = input.replaceAll('-', '+').replaceAll('_', '/') + pad;
  return Buffer.from(normalized, 'base64').toString('utf8');
}

export function signSessionToken(admin: AuthAdmin): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload: TokenPayload = {
    sub: admin.id,
    email: admin.email,
    name: admin.name,
    role: admin.role || 'owner',
    exp: Math.floor(Date.now() / 1000) + config.sessionTtlHours * 3600,
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', config.sessionSecret)
    .update(`${header}.${body}`)
    .digest();
  return `${header}.${body}.${base64UrlEncode(sig)}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = base64UrlEncode(
      crypto.createHmac('sha256', config.sessionSecret).update(`${header}.${body}`).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const payload = JSON.parse(base64UrlDecode(body)) as TokenPayload;
    if (!payload.sub || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  let token = req.cookies?.[config.sessionCookieName] as string | undefined;
  const authHeader = req.headers.authorization;
  if (!token && authHeader?.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  }

  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please log in.' });
    return;
  }

  const payload = verifySessionToken(token);
  if (!payload) {
    res.clearCookie(config.sessionCookieName, { path: '/' });
    res.status(401).json({ error: 'Session expired or invalid. Please log in again.' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare('SELECT id, email, name, role, is_active FROM admins WHERE id = ?')
    .get(payload.sub) as (AuthAdmin & { is_active: number }) | undefined;

  if (!row || !row.is_active) {
    res.clearCookie(config.sessionCookieName, { path: '/' });
    res.status(401).json({ error: 'Your account is disabled or no longer exists.' });
    return;
  }

  req.admin = { id: row.id, email: row.email, name: row.name, role: row.role || 'owner' };
  next();
}

export function requireOwner(req: Request, res: Response, next: NextFunction): void {
  if (!req.admin || req.admin.role !== 'owner') {
    res.status(403).json({ error: 'Owner permission is required for this action.' });
    return;
  }
  next();
}

// Lightweight in-memory brute-force protection for login
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000;

export function loginRateLimit(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const record = loginAttempts.get(ip);

  if (!record || record.resetAt < now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    next();
    return;
  }

  if (record.count >= MAX_ATTEMPTS) {
    const mins = Math.ceil((record.resetAt - now) / 60000);
    res.status(429).json({
      error: `Too many login attempts. Please try again in ${mins} minute(s).`,
    });
    return;
  }

  record.count += 1;
  next();
}

export function clearLoginRateLimit(req: Request): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  loginAttempts.delete(ip);
}
