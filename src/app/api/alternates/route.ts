import { NextRequest, NextResponse } from 'next/server';
import { recordSwap } from '@/lib/kit';
import { updateKit, voterId } from '@/lib/publicdb';
import { currentUser, publicUser, saveUser, unauthorized } from '@/lib/user';

/** Body: { original, gymId, alt: { templateId, title } | null } */
export async function PUT(req: NextRequest) {
  const u = await currentUser(req);
  if (!u) return unauthorized();
  const b = await req.json().catch(() => null);
  const original = String(b?.original ?? '');
  const gymId = String(b?.gymId ?? '');
  if (!original || !u.gyms.some((g) => g.id === gymId)) return NextResponse.json({ error: 'Bad request' }, { status: 400 });

  const alternates = { ...u.alternates, [original]: { ...(u.alternates[original] ?? {}) } };
  if (b?.alt?.templateId) {
    if (b.alt.templateId === original) return NextResponse.json({ error: 'Pick a different exercise.' }, { status: 400 });
    alternates[original][gymId] = { templateId: String(b.alt.templateId), title: String(b.alt.title ?? '').slice(0, 120) };
  } else {
    delete alternates[original][gymId];
    if (!Object.keys(alternates[original]).length) delete alternates[original];
  }
  const next = { ...u, alternates };
  await saveUser(next);
  const gym = u.gyms.find((g) => g.id === gymId);
  if (gym?.publicId && u.shareKit !== false) {
    const alt = alternates[original]?.[gymId];
    const originalTitle = String(b?.originalTitle ?? '').slice(0, 120);
    await updateKit(gym.publicId, (k) => recordSwap(k, voterId(u.id), original, originalTitle, alt ? { id: alt.templateId, title: alt.title } : null));
  }
  return NextResponse.json({ user: publicUser(next) });
}
