import { NextRequest, NextResponse } from 'next/server';
import { routinesAndTemplates, suggestionsFor, withSwaps } from '@/lib/gyms';
import { recordSwap } from '@/lib/kit';
import { updateKit, voterId } from '@/lib/publicdb';
import { switchGym } from '@/lib/switch';
import { currentUser, loadUser, publicUser, saveUser, unauthorized } from '@/lib/user';

export const dynamic = 'force-dynamic';

/** Swaps for every exercise in your routines that this gym can't do. */
export async function GET(req: NextRequest) {
  const u0 = await currentUser(req);
  if (!u0) return unauthorized();
  const gym = u0.gyms.find((g) => g.id === new URL(req.url).searchParams.get('gymId'));
  if (!gym) return NextResponse.json({ error: 'Unknown gym' }, { status: 404 });
  const { routines, templates, user } = await routinesAndTemplates(u0);
  return NextResponse.json(await suggestionsFor(user, gym, routines, templates));
}

/** Body: { gymId, items: [{ original, originalTitle, alt, altTitle }] } — saves them all, re-applies if you're there. */
export async function POST(req: NextRequest) {
  const u = await currentUser(req);
  if (!u) return unauthorized();
  const b = await req.json().catch(() => null);
  const gym = u.gyms.find((g) => g.id === b?.gymId);
  const items = Array.isArray(b?.items) ? b.items.slice(0, 100).map((i: Record<string, unknown>) => ({
    original: String(i.original), originalTitle: String(i.originalTitle ?? '').slice(0, 120), alt: String(i.alt), altTitle: String(i.altTitle ?? '').slice(0, 120),
  })).filter((i: { original: string; alt: string }) => i.original && i.alt && i.original !== i.alt) : [];
  if (!gym || !items.length) return NextResponse.json({ error: 'Nothing to save' }, { status: 400 });

  await saveUser(withSwaps(u, gym.id, items));
  if (gym.publicId && u.shareKit !== false) {
    const voter = voterId(u.id);
    await updateKit(gym.publicId, (k) => items.reduce((acc: typeof k, i: typeof items[number]) => recordSwap(acc, voter, i.original, i.originalTitle, { id: i.alt, title: i.altTitle }), k));
  }
  let summary = `${items.length} swap${items.length === 1 ? '' : 's'} saved for ${gym.name}`;
  if (u.activeGymId === gym.id) summary = (await switchGym((await loadUser(u.id))!, gym.id)).summary;
  return NextResponse.json({ summary, user: publicUser((await loadUser(u.id))!) });
}
