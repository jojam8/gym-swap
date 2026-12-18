import { createHmac, timingSafeEqual } from 'node:crypto';
// Post-workout check: compares a saved workout with the swaps that were set up for it. Pure.
import type { AppliedSwap, ExerciseTemplate, InboxItem, Workout } from './types';

export function reviewWorkout(
  workout: Workout,
  applied: AppliedSwap[],
  routineTemplateIds: string[],
  templates: Map<string, Pick<ExerciseTemplate, 'primary_muscle_group'>>,
  gym: { id: string; name: string },
): InboxItem[] {
  const done = workout.exercises.map((e) => ({ id: e.exercise_template_id, title: e.title }));
  const doneIds = new Set(done.map((d) => d.id));
  const inRoutine = new Set(routineTemplateIds);
  const out: InboxItem[] = [];
  for (const s of applied) {
    if (doneIds.has(s.alt)) continue; // did the swap: all good
    const base = {
      id: `${workout.id}:${s.original}`,
      at: workout.end_time,
      gymId: gym.id,
      gymName: gym.name,
      original: s.original,
      originalTitle: s.originalTitle,
      alt: s.alt,
      altTitle: s.altTitle,
    };
    if (doneIds.has(s.original)) {
      out.push({ ...base, kind: 'did-original' });
      continue;
    }
    // swapped it in the workout for something else that works the same muscle
    const muscle = templates.get(s.alt)?.primary_muscle_group ?? templates.get(s.original)?.primary_muscle_group;
    const other = done.find((d) => !inRoutine.has(d.id) && d.id !== s.original && muscle && templates.get(d.id)?.primary_muscle_group === muscle);
    if (other) out.push({ ...base, kind: 'did-other', did: other.id, didTitle: other.title });
  }
  return out;
}

/** Hevy signs webhooks with HMAC-SHA256 of the raw body, keyed with the client secret. */
export function signatureOk(raw: string, header: string | null, secret: string): boolean {
  const expected = 'sha256=' + createHmac('sha256', secret).update(raw).digest('hex');
  const got = header ?? '';
  return got.length === expected.length && timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}
