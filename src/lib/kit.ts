// Kit lists: what a gym has. Pure functions, no I/O.
import type { ExerciseTemplate, PrivateKit, Vote } from './types';

export const EQUIPMENT = ['barbell', 'dumbbell', 'kettlebell', 'machine', 'plate', 'resistance_band', 'suspension'] as const;
export type Equipment = (typeof EQUIPMENT)[number];
export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  barbell: 'Barbells and racks',
  dumbbell: 'Dumbbells',
  kettlebell: 'Kettlebells',
  machine: 'Machines and cables',
  plate: 'Plate-loaded machines',
  resistance_band: 'Resistance bands',
  suspension: 'Suspension trainer',
};

/** Shared kit list for one real gym. Voters are anonymous hashes, never user ids. */
export interface PublicKit {
  id: string;
  name: string;
  lat: number;
  lng: number;
  osm?: string | null;
  createdAt: string;
  updatedAt: string;
  equipment: Record<string, Record<string, Vote>>;
  exercises: Record<string, { title: string; votes: Record<string, Vote>; seen: Record<string, string> }>;
  swaps: Record<string, { title: string; to: Record<string, { title: string; by: Record<string, 1> }> }>;
}

export type State = Vote | 'unknown';
export interface Tally { state: State; has: number; missing: number; seen: number; mine?: Vote }
export interface KitView {
  equipment: Record<string, Tally>;
  exercises: Record<string, Tally & { title: string }>;
}

export function emptyKit(id: string, name: string, lat: number, lng: number, osm?: string | null): PublicKit {
  const now = new Date().toISOString();
  return { id, name, lat, lng, osm: osm ?? null, createdAt: now, updatedAt: now, equipment: {}, exercises: {}, swaps: {} };
}

/**
 * Counts votes. Logging an exercise at a gym counts as a "has" for anyone who hasn't voted.
 * Your own vote always wins for you; otherwise the majority decides.
 */
export function tally(votes: Record<string, Vote> = {}, seen: Record<string, string> = {}, me?: string): Tally {
  let has = 0;
  let missing = 0;
  for (const v of Object.values(votes)) v === 'has' ? has++ : missing++;
  const seenOnly = Object.keys(seen).filter((k) => !votes[k]).length;
  has += seenOnly;
  const mine = me ? votes[me] ?? (seen[me] ? 'has' : undefined) : undefined;
  const state: State = mine ?? (has > missing ? 'has' : missing > has ? 'missing' : 'unknown');
  return { state, has, missing, seen: Object.keys(seen).length, ...(mine ? { mine } : {}) };
}

export function kitView(kit: PublicKit | null, me: string, priv?: PrivateKit | null): KitView {
  const view: KitView = { equipment: {}, exercises: {} };
  if (kit) {
    for (const [k, v] of Object.entries(kit.equipment)) view.equipment[k] = tally(v, {}, me);
    for (const [k, v] of Object.entries(kit.exercises)) view.exercises[k] = { title: v.title, ...tally(v.votes, v.seen, me) };
  }
  if (priv) {
    for (const e of EQUIPMENT) view.equipment[e] = { state: priv.missingEquipment.includes(e) ? 'missing' : 'has', has: 0, missing: 0, seen: 0 };
    for (const id of priv.missingExercises) view.exercises[id] = { title: view.exercises[id]?.title ?? '', state: 'missing', has: 0, missing: 0, seen: 0 };
  }
  return view;
}

/** Can this exercise be done here? Exercise-level knowledge beats equipment-level. */
export function canDo(t: Pick<ExerciseTemplate, 'id' | 'equipment'>, view: KitView): boolean {
  const ex = view.exercises[t.id];
  if (ex?.state === 'missing') return false;
  if (ex?.state === 'has') return true;
  if (!t.equipment || t.equipment === 'none' || t.equipment === 'other') return true;
  return view.equipment[t.equipment]?.state !== 'missing';
}

/** Number of people who swapped `original` for `alt` at this gym. */
export const swapCount = (kit: PublicKit | null, original: string, alt: string) => Object.keys(kit?.swaps[original]?.to[alt]?.by ?? {}).length;

// ---- mutations (return a new kit) ----

export function vote(kit: PublicKit, voter: string, kind: 'equipment' | 'exercise', key: string, value: Vote | null, title = ''): PublicKit {
  const next: PublicKit = structuredClone(kit);
  if (kind === 'equipment') {
    const v = (next.equipment[key] ??= {});
    if (value) v[voter] = value;
    else delete v[voter];
  } else {
    const e = (next.exercises[key] ??= { title, votes: {}, seen: {} });
    if (title) e.title = title;
    if (value) e.votes[voter] = value;
    else delete e.votes[voter];
  }
  next.updatedAt = new Date().toISOString();
  return next;
}

export function recordSeen(kit: PublicKit, voter: string, done: { id: string; title: string }[], at: string): PublicKit {
  const next: PublicKit = structuredClone(kit);
  for (const d of done) {
    const e = (next.exercises[d.id] ??= { title: d.title, votes: {}, seen: {} });
    e.seen[voter] = at;
  }
  next.updatedAt = new Date().toISOString();
  return next;
}

/** Records (or clears, alt = null) one person's swap for an exercise at this gym. */
export function recordSwap(kit: PublicKit, voter: string, original: string, originalTitle: string, alt: { id: string; title: string } | null): PublicKit {
  const next: PublicKit = structuredClone(kit);
  const s = (next.swaps[original] ??= { title: originalTitle, to: {} });
  for (const t of Object.values(s.to)) delete t.by[voter];
  if (alt) (s.to[alt.id] ??= { title: alt.title, by: {} }).by[voter] = 1;
  for (const [k, t] of Object.entries(s.to)) if (!Object.keys(t.by).length) delete s.to[k];
  if (!Object.keys(s.to).length) delete next.swaps[original];
  next.updatedAt = new Date().toISOString();
  return next;
}

/** What the public page and API show: counts only. */
export function publicSummary(kit: PublicKit) {
  const eq = Object.fromEntries(EQUIPMENT.map((e) => [e, tally(kit.equipment[e])]));
  const exercises = Object.entries(kit.exercises)
    .map(([id, e]) => ({ id, title: e.title, ...tally(e.votes, e.seen) }))
    .sort((a, b) => b.has + b.missing - (a.has + a.missing) || a.title.localeCompare(b.title));
  const swaps = Object.entries(kit.swaps)
    .flatMap(([id, s]) => Object.entries(s.to).map(([alt, t]) => ({ original: id, originalTitle: s.title, alt, altTitle: t.title, people: Object.keys(t.by).length })))
    .sort((a, b) => b.people - a.people);
  const contributors = new Set<string>();
  for (const v of Object.values(kit.equipment)) Object.keys(v).forEach((k) => contributors.add(k));
  for (const e of Object.values(kit.exercises)) [...Object.keys(e.votes), ...Object.keys(e.seen)].forEach((k) => contributors.add(k));
  for (const s of Object.values(kit.swaps)) for (const t of Object.values(s.to)) Object.keys(t.by).forEach((k) => contributors.add(k));
  return { id: kit.id, name: kit.name, lat: kit.lat, lng: kit.lng, updatedAt: kit.updatedAt, contributors: contributors.size, equipment: eq, exercises, swaps };
}

// ---- travel presets ----
export const PRESETS: Record<string, { label: string; detail: string; kit: PrivateKit }> = {
  dumbbells: {
    label: 'Dumbbells only',
    detail: 'Dumbbells, a bench and bodyweight.',
    kit: { missingEquipment: ['barbell', 'kettlebell', 'machine', 'plate', 'resistance_band', 'suspension'], missingExercises: [] },
  },
  hotel: {
    label: 'Hotel gym',
    detail: 'Dumbbells, a cable stack and a couple of machines.',
    kit: { missingEquipment: ['barbell', 'kettlebell', 'plate', 'resistance_band', 'suspension'], missingExercises: [] },
  },
  bodyweight: {
    label: 'Bodyweight only',
    detail: 'No equipment at all.',
    kit: { missingEquipment: [...EQUIPMENT], missingExercises: [] },
  },
};
