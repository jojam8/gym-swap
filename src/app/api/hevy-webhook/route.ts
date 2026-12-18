import { NextRequest, NextResponse } from 'next/server';
import { clientCreds, hevyFor } from '@/lib/hevy';
import { expireTravel } from '@/lib/gyms';
import { recordSeen } from '@/lib/kit';
import { updateKit, voterId } from '@/lib/publicdb';
import { reviewWorkout, signatureOk } from '@/lib/review';
import { templateMap, templatesFor } from '@/lib/templates';
import { loadUser, saveUser } from '@/lib/user';

/**
 * Hevy calls this when a connected user saves a workout. It checks the workout against the
 * swaps that were set up, and logs which exercises were done at the gym (for the public kit list).
 * Always answers 200 for a genuine request so Hevy doesn't retry.
 */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!signatureOk(raw, req.headers.get('hevy-signature'), clientCreds().secret)) return new NextResponse('Bad signature', { status: 401 });
  let body: { type?: string; workoutId?: string; userId?: string };
  try {
    body = JSON.parse(raw);
  } catch {
    return new NextResponse('ok');
  }
  if (body.type !== 'workout.created' || !body.workoutId || !body.userId) return new NextResponse('ok');

  try {
    let u = await loadUser(body.userId);
    if (!u) return new NextResponse('ok');
    u = await expireTravel(u);
    const gym = u.gyms.find((g) => g.id === u!.activeGymId);
    if (!gym) return new NextResponse('ok');

    const hevy = hevyFor(u);
    const workout = await hevy.workout(body.workoutId);
    const started = Date.parse(workout.start_time);
    const switchedAt = Date.parse(u.log[0]?.at ?? '1970-01-01');
    if (switchedAt > started + 3 * 3_600_000) return new NextResponse('ok'); // switched long after this workout

    const templates = templateMap(await templatesFor(hevy, u.id));
    if (gym.publicId && u.shareKit !== false) {
      const done = workout.exercises.filter((e) => !templates.get(e.exercise_template_id)?.is_custom).map((e) => ({ id: e.exercise_template_id, title: e.title }));
      await updateKit(gym.publicId, (k) => recordSeen(k, voterId(u!.id), done, workout.start_time));
    }
    const rid = workout.routine_id;
    const applied = rid ? u.applied[rid] ?? [] : [];
    if (rid && applied.length) {
      const routine = await hevy.routine(rid).catch(() => null);
      const items = reviewWorkout(workout, applied, routine?.exercises.map((e) => e.exercise_template_id) ?? [], templates, gym);
      const known = new Set((u.inbox ?? []).map((i) => i.id));
      const fresh = items.filter((i) => !known.has(i.id));
      if (fresh.length) {
        const latest = (await loadUser(u.id)) ?? u;
        await saveUser({ ...latest, ...(hevy.user !== u ? { tokens: hevy.user.tokens } : {}), inbox: [...fresh, ...(latest.inbox ?? [])].slice(0, 20) });
      } else if (hevy.user !== u) await saveUser(hevy.user);
    }
  } catch (e) {
    console.error('webhook', e);
  }
  return new NextResponse('ok');
}
