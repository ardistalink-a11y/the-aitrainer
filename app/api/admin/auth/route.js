import { NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  createSessionToken,
  getCookieOptions,
  isAdminConfigured,
  isAuthenticatedRequest,
  verifyPin,
} from '../../../../lib/adminAuth';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    configured: isAdminConfigured(),
    authenticated: isAuthenticatedRequest(),
  });
}

export async function POST(request) {
  if (!isAdminConfigured()) {
    return NextResponse.json(
      { error: 'ADMIN_PIN belum diatur di Vercel Environment Variables.' },
      { status: 503 }
    );
  }
  const body = await request.json().catch(() => ({}));
  if (!verifyPin(body.pin)) {
    return NextResponse.json({ error: 'PIN salah.' }, { status: 401 });
  }
  const token = createSessionToken();
  const res = NextResponse.json({ ok: true });
  res.cookies.set({ ...getCookieOptions(), value: token });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set({
    name: ADMIN_COOKIE_NAME,
    value: '',
    httpOnly: true,
    path: '/',
    maxAge: 0,
  });
  return res;
}
