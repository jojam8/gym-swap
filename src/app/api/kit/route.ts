import { NextRequest, NextResponse } from 'next/server';
import { originalExercises, routinesAndTemplates, viewFor } from '@/lib/gyms';
import { EQUIPMENT, EQUIPMENT_LABEL, vote } from '@/lib/kit';
import { updateKit, voterId } from '@/lib/publicdb';
import { currentUser, saveUser, unauthorized } from '@/lib/user';
import type { Vote } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** The kit list for one of your gyms: equipment, plus every exercise in your routines. */
export async function GET(req: NextRequest) {
  const u0 = await currentUser(req);
  if (!u0) return unauthorized();
  const gym = u0.gyms.find((g) => g.id === new URL(req.url).searchParams.get('gymId'));
  if (!gym) return NextResponse.json({ error: 'Unknown gym' }, { status: 404 });
  const { routines, templates, user } = await routinesAndTemplates(u0);
  const { view, kit } = await viewFor(user, gym);
  const byId = new Map(templates.map((t) => [t.id, t]));
  const none = { state: 'unknown', has: 0, missing: 0, seen: 0 };
  return NextResponse.json({
    shared: !!gym.publicId,
    publicId: gym.publicId ?? null,
    contributors: kit ? new Set([...Object.values(kit.equipment).flatMap(Object.keys), ...Object.values(kit.exercises).flatMap((e) => [...Object.keys(e.votes), ...Object.keys(e.seen)])]).size : 0,
    equipment: EQUIPMENT.map((e) => ({ id: e, label: EQUIPMENT_LABEL[e], ...(view.equipment[e] ?? none) })),
    exercises: originalExercises(user, routines).map((x) => ({
      ...x,
      equipment: byId.get(x.id)?.equipment ?? 'other',
      thumbnail: byId.get(x.id)?.thumbnail_url ?? null,
      ...(view.exercises[x.id] ?? none),
    })),
  });
}

/** Body: { gymId, kind: 'equipment' | 'exercise', key, value: 'has' | 'missing' | null, title? } */
export async function PUT(req: NextRequest) {
  const u = await currentUser(req);
  if (!u) return unauthorized();
  const b = await req.json().catch(() => null);
  const gym = u.gyms.find((g) => g.id === b?.gymId);
  const kind = b?.kind === 'equipment' ? 'equipment' : b?.kind === 'exercise' ? 'exercise' : null;
  const value: Vote | null = b?.value === 'has' || b?.value === 'missing' ? b.value : null;
  const key = String(b?.key ?? '').slice(0, 64);
  if (!gym || !kind || !key) return NextResponse.json({ error: 'Bad request' }, { status: 400 });

  if (gym.publicId) {
    await updateKit(gym.publicId, (k) => vote(k, voterId(u.id), kind, key, value, String(b?.title ?? '').slice(0, 120)));
  } else {
    const pk = { ...(u.privateKit ?? {}) };
    const cur = pk[gym.id] ?? { missingEquipment: [], missingExercises: [] };
    const field = kind === 'equipment' ? 'missingEquipment' : 'missingExercises';
    const list = cur[field].filter((x) => x !== key);
    if (value === 'missing') list.push(key);
    pk[gym.id] = { ...cur, [field]: list };
    await saveUser({ ...u, privateKit: pk });
  }
  return NextResponse.json({ ok: true });
}
