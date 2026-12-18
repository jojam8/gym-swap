// Signed cookie holding the Hevy user id. HMAC-SHA256 with SESSION_SECRET.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'gs_session';
export const STATE_COOKIE = 'gs_state';

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET must be set (32+ characters).');
  return s;
}

const sign = (v: string) => createHmac('sha256', secret()).update(v).digest('base64url');

export function sealSession(userId: string): string {
  return `${userId}.${sign(userId)}`;
}

export function openSession(cookie: string | undefined): string | null {
  if (!cookie) return null;
  const i = cookie.lastIndexOf('.');
  if (i < 1) return null;
  const [id, sig] = [cookie.slice(0, i), cookie.slice(i + 1)];
  const want = Buffer.from(sign(id));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) ? id : null;
}

export const randomToken = (bytes = 24) => randomBytes(bytes).toString('base64url');

export const cookieOpts = (maxAgeS: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: maxAgeS,
});
