import crypto from 'node:crypto';
import { cookies } from 'next/headers';

export const ADMIN_COOKIE_NAME = 'evalora_admin_session';
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function getPinSecret() {
  return String(process.env.ADMIN_PIN || '').trim();
}

function getSigningKey() {
  const base = process.env.ADMIN_SESSION_SECRET || process.env.SUPABASE_SECRET_KEY || getPinSecret();
  return crypto.createHash('sha256').update(`evalora-admin-v1:${base}`).digest();
}

export function isAdminConfigured() {
  return getPinSecret().length >= 4;
}

export function verifyPin(inputPin) {
  const expected = getPinSecret();
  if (!expected || !inputPin) return false;
  const a = Buffer.from(String(inputPin).trim(), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createSessionToken() {
  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE;
  const payload = `admin.${exp}`;
  const sig = crypto.createHmac('sha256', getSigningKey()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || !isAdminConfigured()) return false;
  const parts = String(token).split('.');
  if (parts.length !== 3 || parts[0] !== 'admin') return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const payload = `${parts[0]}.${parts[1]}`;
  const expectedSig = crypto.createHmac('sha256', getSigningKey()).update(payload).digest('base64url');
  const a = Buffer.from(parts[2], 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function isAuthenticatedRequest() {
  try {
    const cookieStore = cookies();
    const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
    return verifySessionToken(token);
  } catch {
    return false;
  }
}

export function getCookieOptions() {
  return {
    name: ADMIN_COOKIE_NAME,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  };
}
