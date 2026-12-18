// The core of Gym Swap. Pure functions, no I/O: easy to test.
//
// A routine in Hevy is always stored "as worn" for the gym you're at. To move to another gym:
//   1. undo the swaps applied for the previous gym (alt -> original)
//   2. apply the swaps for the new gym (original -> alt)
// Whatever leaves the routine is "parked" (its sets and notes), so its weights come back
// next time instead of being lost.
import type { Alternates, AppliedSwap, ExerciseTemplate, HistorySet, Parked, Routine, RoutineSet, RoutineUpdate } from './types';

type SetIn = Omit<RoutineSet, 'index'>;
type ExIn = RoutineUpdate['exercises'][number] & { title: string };

export interface SwitchPlan {
  body: RoutineUpdate;
  applied: AppliedSwap[];
  parked: Record<string, Parked>; // entries to merge into the user's parked store
  changes: { from: string; to: string }[];
  changed: boolean;
}

const cleanSet = (s: RoutineSet): SetIn => ({
  type: s.type,
  weight_kg: s.weight_kg,
  reps: s.reps,
  distance_meters: s.distance_meters,
  duration_seconds: s.duration_seconds,
  custom_metric: s.custom_metric,
  ...(s.rep_range ? { rep_range: s.rep_range } : {}),
});

/** Notes as Hevy returns them, as plain strings. Falls back to the legacy single note. */
export function noteStrings(e: Routine['exercises'][number]): string[] {
  if (e.pinned_notes?.length) return e.pinned_notes.map((n) => n.content).filter(Boolean);
  return e.notes ? [e.notes] : [];
}

/** Sets from the most recent workout in an exercise's history. */
export function setsFromHistory(history: HistorySet[]): SetIn[] | null {
  if (!history.length) return null;
  const latest = history.reduce((a, b) => (b.workout_start_time > a.workout_start_time ? b : a));
  return history
    .filter((h) => h.workout_id === latest.workout_id)
    .map((h) => ({
      type: h.set_type,
      weight_kg: h.weight_kg,
      reps: h.reps,
      distance_meters: h.distance_meters,
      duration_seconds: h.duration_seconds,
      custom_metric: h.custom_metric,
    }));
}

/** Notes Gym Swap adds itself start with this, and are never parked. */
export const NOTE_PREFIX = 'Gym Swap:';
const ownNotes = (notes: { content: string }[]) => notes.map((n) => n.content).filter((c) => !c.startsWith(NOTE_PREFIX));

// Rough share of a "squat-strength" load each lift moves, from common strength standards.
// Only used for a cautious first guess on an exercise you've never logged.
const LIFT_SCALE: [RegExp, number][] = [
  [/leg press/i, 2.4], [/hack squat/i, 1.3], [/hip thrust/i, 1.3], [/romanian|rdl|stiff/i, 0.9], [/deadlift/i, 1.25], [/calf/i, 1.0], [/shrug/i, 1.0],
  [/squat/i, 1.0], [/incline.*press/i, 0.65], [/bench press|chest press/i, 0.8], [/overhead|shoulder press|military/i, 0.5],
  [/pulldown|pull down/i, 0.65], [/row/i, 0.6], [/leg extension/i, 0.6], [/leg curl/i, 0.45], [/dip/i, 0.6],
  [/curl/i, 0.3], [/extension|pushdown|kickback|skull/i, 0.3], [/fly|flye|raise|pec deck/i, 0.22],
];
const PER_HAND: Record<string, number> = { dumbbell: 0.45, kettlebell: 0.45 };
function liftScale(t: Pick<ExerciseTemplate, 'title' | 'equipment'>): number | null {
  const hit = LIFT_SCALE.find(([re]) => re.test(t.title));
  if (!hit) return null;
  return hit[1] * (PER_HAND[t.equipment] ?? 1);
}

/**
 * First-guess sets for an exercise you've never logged, from the one it replaces.
 * Conservative (85% of the scaled load, 70% when the equipment changes), rounded down.
 * Null when there's no sound basis.
 */
export function estimateSets(
  sets: SetIn[],
  from: Pick<ExerciseTemplate, 'title' | 'type' | 'equipment'>,
  to: Pick<ExerciseTemplate, 'title' | 'type' | 'equipment'>,
): SetIn[] | null {
  if (from.type !== 'weight_reps' || to.type !== 'weight_reps') return null;
  const a = liftScale(from);
  const b = liftScale(to);
  if (!a || !b || !sets.some((s) => s.weight_kg)) return null;
  const ratio = (b / a) * (from.equipment === to.equipment ? 0.85 : 0.7);
  const step = PER_HAND[to.equipment] ? 2 : 2.5;
  return sets.map((s) => ({
    ...s,
    weight_kg: s.weight_kg == null ? null : Math.max(step, Math.floor((s.weight_kg * ratio) / step) * step),
  }));
}

/** Same number and types of sets, no weights: for an exercise you've never done. */
const blankLike = (sets: SetIn[]): SetIn[] => sets.map((s) => ({ ...s, weight_kg: null, rep_range: s.rep_range ?? null }));

/**
 * Plans the routine for `targetGymId` (null = routine as you wrote it).
 * `applied` = swaps currently in this routine, `history` = latest sets for alternates you've
 * never had swapped in before (fetch them for planNeedsHistory()).
 */
export function planSwitch(
  routine: Routine,
  opts: {
    targetGymId: string | null;
    alternates: Alternates;
    applied: AppliedSwap[];
    parked: Record<string, Parked>;
    history?: Record<string, SetIn[] | null>;
    templates?: Map<string, Pick<ExerciseTemplate, 'title' | 'type' | 'equipment'>>;
  },
): SwitchPlan {
  const parked: Record<string, Parked> = {};
  const getParked = (id: string) => parked[id] ?? opts.parked[id];
  const changes: { from: string; to: string }[] = [];

  let exercises: ExIn[] = routine.exercises.map((e) => ({
    title: e.title,
    exercise_template_id: e.exercise_template_id,
    superset_id: e.superset_id,
    rest_seconds: e.rest_seconds,
    pinned_notes: noteStrings(e).map((content) => ({ content })),
    sets: e.sets.map(cleanSet),
  }));
  const before = exercises.map((e) => e.exercise_template_id).join('|');

  // 1. undo previous swaps
  const pending = [...opts.applied];
  exercises = exercises.map((e) => {
    const i = pending.findIndex((s) => s.alt === e.exercise_template_id);
    if (i < 0) return e;
    const [swap] = pending.splice(i, 1);
    parked[swap.alt] = { sets: e.sets, notes: ownNotes(e.pinned_notes) };
    const back = getParked(swap.original);
    return {
      ...e,
      title: swap.originalTitle,
      exercise_template_id: swap.original,
      sets: back?.sets ?? blankLike(e.sets),
      pinned_notes: (back?.notes ?? []).map((content) => ({ content })),
    };
  });

  // 2. apply swaps for the new gym
  const applied: AppliedSwap[] = [];
  if (opts.targetGymId) {
    const used = new Set(exercises.map((e) => e.exercise_template_id));
    exercises = exercises.map((e) => {
      const alt = opts.alternates[e.exercise_template_id]?.[opts.targetGymId!];
      // skip if the alternate is already elsewhere in this routine (Hevy would show it twice)
      if (!alt || alt.templateId === e.exercise_template_id || used.has(alt.templateId)) return e;
      used.add(alt.templateId);
      parked[e.exercise_template_id] = { sets: e.sets, notes: ownNotes(e.pinned_notes) };
      const p = getParked(alt.templateId);
      const known = p?.sets ?? opts.history?.[alt.templateId];
      const from = opts.templates?.get(e.exercise_template_id);
      const to = opts.templates?.get(alt.templateId);
      const estimate = !known?.length && from && to ? estimateSets(e.sets, from, to) : null;
      const sets = known?.length ? known : estimate ?? blankLike(e.sets);
      const notes = [...(p?.notes ?? [])];
      if (estimate) notes.push(`${NOTE_PREFIX} starting weight estimated from ${e.title}. Adjust after your first set.`);
      applied.push({ original: e.exercise_template_id, originalTitle: e.title, alt: alt.templateId, altTitle: alt.title });
      return {
        ...e,
        title: alt.title,
        exercise_template_id: alt.templateId,
        sets,
        pinned_notes: notes.map((content) => ({ content })),
      };
    });
  }

  const after = exercises.map((e) => e.exercise_template_id).join('|');
  const titlesBefore = routine.exercises.map((e) => e.title);
  exercises.forEach((e, i) => {
    if (e.exercise_template_id !== routine.exercises[i].exercise_template_id) changes.push({ from: titlesBefore[i], to: e.title });
  });

  return {
    body: {
      title: routine.title,
      ...(routine.folder_id !== undefined ? { folder_id: routine.folder_id } : {}),
      exercises: exercises.map(({ title: _t, ...rest }) => rest),
    },
    applied,
    parked,
    changes,
    changed: before !== after,
  };
}

/** Alternates this switch will bring in that have nothing parked: fetch their history first. */
export function planNeedsHistory(routine: Routine, targetGymId: string | null, alternates: Alternates, parked: Record<string, Parked>, applied: AppliedSwap[]): string[] {
  if (!targetGymId) return [];
  const originals = routine.exercises.map((e) => applied.find((s) => s.alt === e.exercise_template_id)?.original ?? e.exercise_template_id);
  return originals
    .map((id) => alternates[id]?.[targetGymId]?.templateId)
    .filter((id): id is string => !!id && !parked[id]);
}

/** Does any routine exercise have a swap at this gym (now or after undoing current swaps)? */
export function routineHasSwaps(routine: Routine, alternates: Alternates, applied: AppliedSwap[]): boolean {
  return applied.length > 0 || routine.exercises.some((e) => alternates[e.exercise_template_id] && Object.keys(alternates[e.exercise_template_id]).length > 0);
}
