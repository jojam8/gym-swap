// Picks a swap for every exercise a gym can't do. Pure, no I/O.
import { canDo, swapCount, type KitView, type PublicKit } from './kit';
import type { Alternates, ExerciseTemplate } from './types';

export interface Suggestion {
  original: string;
  originalTitle: string;
  alt: string;
  altTitle: string;
  reason: string;
  others: { id: string; title: string }[];
}

const REPS_FAMILY = ['weight_reps', 'reps_only', 'bodyweight_reps', 'bodyweight_assisted_reps'];
const compatible = (a: string, b: string) => a === b || (REPS_FAMILY.includes(a) && REPS_FAMILY.includes(b));

export function suggestSwaps(
  originals: { id: string; title: string }[],
  templates: Map<string, ExerciseTemplate>,
  view: KitView,
  kit: PublicKit | null,
  existing: Alternates,
  gymId: string,
): { suggestions: Suggestion[]; unmatched: { id: string; title: string }[] } {
  const suggestions: Suggestion[] = [];
  const unmatched: { id: string; title: string }[] = [];
  const all = [...templates.values()];
  const seen = new Set<string>();
  // a swap already used for another exercise would show twice in a routine, so spread them out
  const taken = new Set<string>([...originals.map((o) => o.id), ...Object.values(existing).flatMap((g) => (g[gymId] ? [g[gymId].templateId] : []))]);

  for (const o of originals) {
    if (seen.has(o.id)) continue;
    seen.add(o.id);
    const t = templates.get(o.id);
    if (!t || canDo(t, view) || existing[o.id]?.[gymId]) continue;

    const score = (c: ExerciseTemplate) =>
      swapCount(kit, o.id, c.id) * 5 +
      Math.min(view.exercises[c.id]?.has ?? 0, 3) +
      c.secondary_muscle_groups.filter((m) => t.secondary_muscle_groups.includes(m)).length +
      (c.type === t.type ? 3 : 0) +
      (view.equipment[c.equipment]?.state === 'has' ? 1 : 0) -
      c.title.length / 100; // plainer names first on ties

    const cands = all
      .filter((c) => c.id !== t.id && !c.is_custom && c.primary_muscle_group === t.primary_muscle_group && compatible(c.type, t.type) && canDo(c, view))
      .sort((a, b) => score(b) - score(a));

    if (!cands.length) {
      unmatched.push(o);
      continue;
    }
    const best = cands.find((c) => !taken.has(c.id)) ?? cands[0];
    taken.add(best.id);
    const n = swapCount(kit, o.id, best.id);
    suggestions.push({
      original: o.id,
      originalTitle: o.title,
      alt: best.id,
      altTitle: best.title,
      reason: n ? `${n} ${n === 1 ? 'person does' : 'people do'} this here instead` : `Same muscles, and this gym has the kit`,
      others: cands.filter((c) => c.id !== best.id).slice(0, 3).map((c) => ({ id: c.id, title: c.title })),
    });
  }
  return { suggestions, unmatched };
}
