import { NextRequest, NextResponse } from 'next/server';
import { exchangeCode } from '@/lib/hevy';
import { cookieOpts, sealSession, SESSION_COOKIE, STATE_COOKIE } from '@/lib/session';
import { loadUser, saveUser } from '@/lib/user';
import type { UserData } from '@/lib/types';

export async function GET(req: NextRequest) {
  const u = new URL(req.url);
  const home = new URL('/', process.env.APP_URL ?? u.origin);
  const fail = (why: string) => NextResponse.redirect(new URL(`/?error=${encodeURIComponent(why)}`, home));

  if (u.searchParams.get('error')) return fail(u.searchParams.get('error') === 'access_denied' ? 'You declined access in Hevy.' : 'Hevy sign-in failed.');
  const code = u.searchParams.get('code');
  const state = u.searchParams.get('state');
  if (!code || !state || state !== req.cookies.get(STATE_COOKIE)?.value) return fail('Sign-in expired. Try again.');

  let t;
  try {
    t = await exchangeCode(code);
  } catch {
    return fail('Could not finish signing in with Hevy.');
  }
  if (!t.user_id) return fail('Hevy did not return a user id.');

  const existing = await loadUser(t.user_id);
  const user: UserData = {
    ...(existing ?? { gyms: [], activeGymId: null, alternates: {}, applied: {}, parked: {}, log: [], shortcutToken: null }),
    id: t.user_id,
    username: t.username ?? existing?.username ?? 'Hevy user',
    profilePic: t.profile_pic ?? existing?.profilePic ?? null,
    tokens: { access: t.access_token, refresh: t.refresh_token, expiresAt: Date.now() + t.expires_in * 1000 },
  };
  await saveUser(user);

  const res = NextResponse.redirect(home);
  res.cookies.set(SESSION_COOKIE, sealSession(user.id), cookieOpts(60 * 60 * 24 * 180));
  res.cookies.delete(STATE_COOKIE);
  return res;
}
