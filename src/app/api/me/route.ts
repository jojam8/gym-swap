import { NextRequest, NextResponse } from 'next/server';
import { del } from '@/lib/store';
import { SESSION_COOKIE } from '@/lib/session';
import { expireTravel } from '@/lib/gyms';
import { switchGym } from '@/lib/switch';
import { currentUser, loadUser, publicUser, shortcutKey, userKey } from '@/lib/user';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  let u = await currentUser(req);
  if (u) u = await expireTravel(u).catch(() => u);
  return NextResponse.json(u ? { user: publicUser(u) } : { user: null });
}

/** Puts every routine back to the original, then deletes everything stored about the user. */
export async function DELETE(req: NextRequest) {
  let u = await currentUser(req);
  if (!u) return NextResponse.json({ ok: true });
  if (u.activeGymId) {
    try {
      await switchGym(u, null);
      u = (await loadUser(u.id)) ?? u;
    } catch (e) {
      return NextResponse.json({ error: `Couldn't restore your routines first: ${e instanceof Error ? e.message : 'error'}. Nothing was deleted.` }, { status: 502 });
    }
  }
  if (u.shortcutToken) await del(shortcutKey(u.shortcutToken));
  await del(`templates/${u.id}`);
  await del(userKey(u.id));
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
