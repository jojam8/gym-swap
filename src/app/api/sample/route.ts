import { NextRequest, NextResponse } from 'next/server';
import { hevyFor } from '@/lib/hevy';
import { suggestionsFor, withoutGym, withSwaps } from '@/lib/gyms';
import { PRESETS } from '@/lib/kit';
import { randomToken } from '@/lib/session';
import { switchGym } from '@/lib/switch';
import { templatesFor } from '@/lib/templates';
import { currentUser, loadUser, publicUser, saveUser, unauthorized } from '@/lib/user';
import type { RoutineUpdate, UserData } from '@/lib/types';

// A routine most gyms can do, built from Hevy's own exercise library (found by name).
const SAMPLE: { title: string; sets: [number, number][] }[] = [
  { title: 'Leg Press (Machine)', sets: [[100, 12], [140, 10], [140, 10]] },
  { title: 'T Bar Row', sets: [[30, 12], [30, 10]] },
  { title: 'Chest Fly (Machine)', sets: [[40, 12], [40, 10]] },
  { title: 'Lat Pulldown (Cable)', sets: [[45, 12], [50, 10]] },
];

/** Makes a sample routine in your Hevy plus two sample gyms, so you can see a swap right away. */
export async function POST(req: NextRequest) {
  const u = await currentUser(req);
  if (!u) return unauthorized();
  if (u.sample) return NextResponse.json({ error: 'You already have the sample. Remove it first.' }, { status: 409 });
  const hevy = hevyFor(u);
  const templates = await templatesFor(hevy, u.id);
  const byTitle = new Map(templates.map((t) => [t.title.toLowerCase(), t]));
  const picked = SAMPLE.map((s) => ({ ...s, t: byTitle.get(s.title.toLowerCase()) })).filter((s) => s.t);
  if (picked.length < 2) return NextResponse.json({ error: 'Couldn’t find the sample exercises in your Hevy library.' }, { status: 500 });

  const folder = await hevy.createFolder('Gym Swap sample').catch(() => null);
  const body: RoutineUpdate = {
    title: 'Gym Swap sample',
    folder_id: folder?.id ?? null,
    exercises: picked.map((s) => ({
      exercise_template_id: s.t!.id,
      superset_id: null,
      rest_seconds: 120,
      pinned_notes: [],
      sets: s.sets.map(([kg, reps]) => ({ type: 'normal' as const, weight_kg: kg, reps, distance_meters: null, duration_seconds: null, custom_metric: null })),
    })),
  };
  const routine = await hevy.createRoutine(body);

  const full = { id: randomToken(6), name: 'Full gym', lat: 0, lng: 0, radiusM: 0, publicId: null, demo: true };
  const hotel = { id: randomToken(6), name: 'Hotel gym', lat: 0, lng: 0, radiusM: 0, publicId: null, demo: true };
  let next: UserData = { ...hevy.user, gyms: [...u.gyms, full, hotel], privateKit: { ...(u.privateKit ?? {}), [hotel.id]: PRESETS.dumbbells.kit }, sample: { routineId: routine.id, gymIds: [full.id, hotel.id] } };
  const { suggestions } = await suggestionsFor(next, hotel, [routine], templates);
  next = withSwaps(next, hotel.id, suggestions);
  await saveUser(next);
  return NextResponse.json({ user: publicUser(next), hotelId: hotel.id, swaps: suggestions.length });
}

/** Removes the sample gyms and their swaps. Hevy doesn't let apps delete routines, so that stays. */
export async function DELETE(req: NextRequest) {
  let u = await currentUser(req);
  if (!u?.sample) return u ? NextResponse.json({ user: publicUser(u) }) : unauthorized();
  if (u.activeGymId && u.sample.gymIds.includes(u.activeGymId)) {
    await switchGym(u, null);
    u = (await loadUser(u.id))!;
  }
  let next = u;
  for (const id of u.sample!.gymIds) next = withoutGym(next, id);
  next = { ...next, sample: null };
  await saveUser(next);
  return NextResponse.json({ user: publicUser(next) });
}
