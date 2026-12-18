import { NextRequest, NextResponse } from 'next/server';
import { clientCreds, HEVY_AUTHORIZE, redirectUri } from '@/lib/hevy';
import { cookieOpts, randomToken, STATE_COOKIE } from '@/lib/session';

export async function GET(req: NextRequest) {
  const state = randomToken(16);
  const url = new URL(HEVY_AUTHORIZE);
  url.searchParams.set('client_id', clientCreds().id);
  url.searchParams.set('redirect_uri', redirectUri(req));
  url.searchParams.set('state', state);
  const res = NextResponse.redirect(url);
  res.cookies.set(STATE_COOKIE, state, cookieOpts(600));
  return res;
}
