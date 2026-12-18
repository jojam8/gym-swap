import { NextRequest, NextResponse } from 'next/server';
import { del, setJSON } from '@/lib/store';
import { randomToken } from '@/lib/session';
import { currentUser, saveUser, shortcutKey, unauthorized } from '@/lib/user';

/** Creates (or replaces) the token the iPhone Shortcut uses. The old one stops working. */
export async function POST(req: NextRequest) {
  const u = await currentUser(req);
  if (!u) return unauthorized();
  if (u.shortcutToken) await del(shortcutKey(u.shortcutToken));
  const token = randomToken(24);
  await setJSON(shortcutKey(token), u.id);
  await saveUser({ ...u, shortcutToken: token });
  return NextResponse.json({ token });
}
