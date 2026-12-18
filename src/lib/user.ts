import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getJSON, setJSON } from './store';
import { openSession, SESSION_COOKIE } from './session';
import type { UserData } from './types';

export const userKey = (id: string) => `user/${id}`;
export const shortcutKey = (token: string) => `shortcut/${token}`;

export const loadUser = (id: string) => getJSON<UserData>(userKey(id));
export const saveUser = (u: UserData) => setJSON(userKey(u.id), u);

/** Signed-in user from the session cookie, or from a Shortcut's bearer token when allowed. */
export async function currentUser(req: NextRequest, opts: { allowShortcut?: boolean } = {}): Promise<UserData | null> {
  const id = openSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (id) return loadUser(id);
  if (opts.allowShortcut) {
    const m = req.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i);
    if (m) {
      const uid = await getJSON<string>(shortcutKey(m[1].trim()));
      if (uid) return loadUser(uid);
    }
  }
  return null;
}

export const unauthorized = () => NextResponse.json({ error: 'Not signed in' }, { status: 401 });

/** Client-safe view of the user (no tokens). */
export function publicUser(u: UserData) {
  const { tokens: _t, parked: _p, ...rest } = u;
  return rest;
}
