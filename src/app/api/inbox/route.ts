import { NextRequest, NextResponse } from 'next/server';
import { recordSwap, vote } from '@/lib/kit';
import { updateKit, voterId } from '@/lib/publicdb';
import { switchGym } from '@/lib/switch';
import { currentUser, loadUser, publicUser, saveUser, unauthorized } from '@/lib/user';

/** Body: { id, action: 'remove' | 'use' | 'dismiss' } — acts on a post-workout check. */
export async function POST(req: NextRequest) {
  const u = await currentUser(req);
  if (!u) return unauthorized();
  const b = await req.json().catch(() => null);
  const item = (u.inbox ?? []).find((i) => i.id === b?.id);
  if (!item) return NextResponse.json({ error: 'Already handled' }, { status: 404 });
  const inbox = (u.inbox ?? []).filter((i) => i.id !== item.id);
  const alternates = { ...u.alternates, [item.original]: { ...(u.alternates[item.original] ?? {}) } };
  let change: { id: string; title: string } | null | undefined;
  if (b?.action === 'remove') {
    delete alternates[item.original][item.gymId];
    change = null;
  } else if (b?.action === 'use' && item.did) {
    alternates[item.original][item.gymId] = { templateId: item.did, title: item.didTitle ?? '' };
    change = { id: item.did, title: item.didTitle ?? '' };
  }
  if (!Object.keys(alternates[item.original]).length) delete alternates[item.original];
  await saveUser({ ...u, inbox, alternates });

  const gym = u.gyms.find((g) => g.id === item.gymId);
  if (change !== undefined && gym?.publicId && u.shareKit !== false) {
    const voter = voterId(u.id);
    await updateKit(gym.publicId, (k) => {
      const next = recordSwap(k, voter, item.original, item.originalTitle, change ?? null);
      // "remove the swap" means this gym has the original after all
      return b?.action === 'remove' ? vote(next, voter, 'exercise', item.original, 'has', item.originalTitle) : next;
    });
  }
  if (change !== undefined && u.activeGymId === item.gymId) await switchGym((await loadUser(u.id))!, item.gymId);
  return NextResponse.json({ user: publicUser((await loadUser(u.id))!) });
}
