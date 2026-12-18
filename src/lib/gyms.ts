// Gym-level operations shared by several routes: kit views, suggestions, travel expiry.
import { hevyFor } from './hevy';
import { kitView, type KitView, type PublicKit } from './kit';
import { getKit, voterId } from './publicdb';
import { suggestSwaps } from './suggest';
import { switchGym } from './switch';
import { templateMap, templatesFor } from './templates';
import { loadUser, saveUser } from './user';
import type { Alternates, ExerciseTemplate, Gym, Routine, UserData } from './types';

/** Removes a gym and everything hanging off it (does not touch Hevy). */
export function withoutGym(u: UserData, gymId: string): UserData {
  const alternates: Alternates = Object.fromEntries(
    Object.entries(u.alternates)
      .map(([orig, byGym]) => [orig, Object.fromEntries(Object.entries(byGym).filter(([g]) => g !== gymId))])
      .filter(([, byGym]) => Object.keys(byGym).length),
  );
  const privateKit = { ...(u.privateKit ?? {}) };
  delete privateKit[gymId];
  return { ...u, gyms: u.gyms.filter((g) => g.id !== gymId), alternates, privateKit };
}

export function withSwaps(u: UserData, gymId: string, items: { original: string; alt: string; altTitle: string }[]): UserData {
  const alternates: Alternates = { ...u.alternates };
  for (const it of items) alternates[it.original] = { ...(alternates[it.original] ?? {}), [gymId]: { templateId: it.alt, title: it.altTitle } };
  return { ...u, alternates };
}

export async function viewFor(u: UserData, gym: Gym): Promise<{ view: KitView; kit: PublicKit | null }> {
  const kit = gym.publicId ? await getKit(gym.publicId) : null;
  return { view: kitView(kit, voterId(u.id), u.privateKit?.[gym.id] ?? null), kit };
}

/** The exercises in your routines as written (swapped ones counted as their originals). */
export function originalExercises(u: UserData, routines: Routine[]): { id: string; title: string }[] {
  const out = new Map<string, string>();
  for (const r of routines)
    for (const e of r.exercises) {
      const s = (u.applied[r.id] ?? []).find((a) => a.alt === e.exercise_template_id);
      if (s) out.set(s.original, s.originalTitle);
      else out.set(e.exercise_template_id, e.title);
    }
  return [...out].map(([id, title]) => ({ id, title }));
}

export async function suggestionsFor(u: UserData, gym: Gym, routines: Routine[], templates: ExerciseTemplate[]) {
  const { view, kit } = await viewFor(u, gym);
  return suggestSwaps(originalExercises(u, routines), templateMap(templates), view, kit, u.alternates, gym.id);
}

/** Ends a travel gym whose dates have passed: switches back, then removes it. */
export async function expireTravel(u: UserData, force = false): Promise<UserData> {
  const t = u.gyms.find((g) => g.travel && (force || Date.parse(g.travel.until) < Date.now()));
  if (!t?.travel) return u;
  const back = t.travel.returnTo && u.gyms.some((g) => g.id === t.travel!.returnTo) ? t.travel.returnTo : null;
  if (u.activeGymId === t.id) {
    await switchGym(u, back);
    u = (await loadUser(u.id)) ?? u;
  }
  const next = withoutGym(u, t.id);
  await saveUser(next);
  return next;
}

export async function routinesAndTemplates(u: UserData) {
  const hevy = hevyFor(u);
  const [routines, templates] = await Promise.all([hevy.routines(), templatesFor(hevy, u.id)]);
  if (hevy.user !== u) await saveUser(hevy.user);
  return { routines, templates, user: hevy.user };
}
