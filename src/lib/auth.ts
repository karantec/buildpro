import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { byId } from './db';

export const COOKIE = 'bp_session';
const MAX_AGE = 60 * 60 * 12; // 12 hours

export type Role = 'admin' | 'manager' | 'viewer';
export type Session = { id: number; name: string; email: string; role: Role };

export function secretKey() {
  const s = process.env.AUTH_SECRET || (process.env.NODE_ENV !== 'production' ? 'dev-only-secret-change-me-32-chars-min!!' : '');
  if (!s) throw new Error('AUTH_SECRET is not set. Start the app with `npm start` or set AUTH_SECRET.');
  return new TextEncoder().encode(s);
}

export const hashPassword = (p: string) => bcrypt.hash(p, 11);
export const verifyPassword = (p: string, h: string) => bcrypt.compare(p, h);

export async function createSession(userId: number) {
  const token = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secretKey());
  const proto = (await headers()).get('x-forwarded-proto');
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: proto === 'https',
    path: '/',
    maxAge: MAX_AGE,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    const u = await byId<{ id: number; name: string; email: string; role: Role; active: number }>('users', payload.uid as number);
    if (!u || !u.active) return null;
    return { id: u.id, name: u.name, email: u.email, role: u.role };
  } catch {
    return null;
  }
}

/** Page guard: redirects to /login when signed out. */
export async function requireUser(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect('/login');
  return s;
}

/** Action guard for data changes. Returns null when the user may not write. */
export async function writer(): Promise<Session | null> {
  const s = await requireUser();
  return s.role === 'viewer' ? null : s;
}

export async function adminOnly(): Promise<Session | null> {
  const s = await requireUser();
  return s.role === 'admin' ? s : null;
}

/* ---------- very small in-memory login throttle ---------- */
const attempts = new Map<string, { n: number; first: number }>();
const WINDOW = 15 * 60 * 1000;
const LIMIT = 8;

export function throttled(key: string): boolean {
  const now = Date.now();
  const a = attempts.get(key);
  if (!a || now - a.first > WINDOW) return false;
  return a.n >= LIMIT;
}
export function noteFailure(key: string) {
  const now = Date.now();
  const a = attempts.get(key);
  if (!a || now - a.first > WINDOW) attempts.set(key, { n: 1, first: now });
  else a.n += 1;
}
export function clearFailures(key: string) {
  attempts.delete(key);
}
