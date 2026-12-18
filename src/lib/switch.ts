// Moves every routine to a gym: fetch, plan, write, remember.
import { hevyFor } from './hevy';
import { planNeedsHistory, planSwitch, setsFromHistory } from './swap';
import { templateMap, templatesFor } from './templates';
import { saveUser } from './user';
import type { UserData } from './types';

export interface SwitchResult {
  gymName: string;
  routines: { id: string; title: string; changes: { from: string; to: string }[]; error?: string }[];
  summary: string;
}

export async function switchGym(input: UserData, targetGymId: string | null): Promise<SwitchResult> {
  const hevy = hevyFor(input);
  let user = input;
  const gym = targetGymId ? user.gyms.find((g) => g.id === targetGymId) : null;
  if (targetGymId && !gym) throw new Error('Unknown gym');
  const gymName = gym?.name ?? 'Original routines';

  const routines = await hevy.routines();
  // used for first-guess weights on exercises you've never logged; switching still works without it
  const templates = targetGymId ? await templatesFor(hevy, user.id).then(templateMap).catch(() => undefined) : undefined;
  const results: SwitchResult['routines'] = [];
  const applied = { ...user.applied };
  let parked = { ...user.parked };

  for (const r of routines) {
    const current = applied[r.id] ?? [];
    const touches = current.length > 0 || r.exercises.some((e) => user.alternates[e.exercise_template_id]);
    if (!touches) continue;
    try {
      const need = planNeedsHistory(r, targetGymId, user.alternates, parked, current);
      const history: Record<string, ReturnType<typeof setsFromHistory>> = {};
      for (const id of need) history[id] = setsFromHistory(await hevy.history(id));

      const plan = planSwitch(r, { targetGymId, alternates: user.alternates, applied: current, parked, history, templates });
      if (!plan.changed) continue;
      await hevy.updateRoutine(r.id, plan.body);
      applied[r.id] = plan.applied;
      parked = { ...parked, ...plan.parked };
      results.push({ id: r.id, title: r.title, changes: plan.changes });
    } catch (e) {
      results.push({ id: r.id, title: r.title, changes: [], error: e instanceof Error ? e.message : String(e) });
    }
  }

  const swaps = results.reduce((n, r) => n + r.changes.length, 0);
  const failed = results.filter((r) => r.error);
  const summary =
    (swaps ? `${gymName}: ${swaps} exercise${swaps === 1 ? '' : 's'} swapped in ${results.length - failed.length} routine${results.length - failed.length === 1 ? '' : 's'}` : `${gymName}: routines already set`) +
    (failed.length ? `. ${failed.length} routine${failed.length === 1 ? '' : 's'} failed: ${failed.map((f) => f.title).join(', ')}` : '');

  user = {
    ...hevy.user, // may carry refreshed tokens
    applied,
    parked,
    activeGymId: targetGymId,
    log: [{ at: new Date().toISOString(), gymId: targetGymId, gymName, summary }, ...user.log].slice(0, 20),
  };
  await saveUser(user);
  return { gymName, routines: results, summary };
}
