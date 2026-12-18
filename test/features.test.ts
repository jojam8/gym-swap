import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { canDo, emptyKit, kitView, PRESETS, publicSummary, recordSeen, recordSwap, tally, vote } from '../src/lib/kit';
import { reviewWorkout, signatureOk } from '../src/lib/review';
import { suggestSwaps } from '../src/lib/suggest';
import { estimateSets, planSwitch, NOTE_PREFIX } from '../src/lib/swap';
import type { ExerciseTemplate, Routine, Workout } from '../src/lib/types';

const T = (id: string, title: string, primary: string, equipment: string, type = 'weight_reps', secondary: string[] = []): ExerciseTemplate => ({
  id, title, type, primary_muscle_group: primary, secondary_muscle_groups: secondary, equipment, is_custom: false,
});
const lib = [
  T('LP', 'Leg Press (Machine)', 'quadriceps', 'machine', 'weight_reps', ['glutes']),
  T('HS', 'Hack Squat (Machine)', 'quadriceps', 'machine', 'weight_reps', ['glutes']),
  T('GS', 'Goblet Squat', 'quadriceps', 'dumbbell', 'weight_reps', ['glutes']),
  T('BS', 'Squat (Barbell)', 'quadriceps', 'barbell', 'weight_reps', ['glutes']),
  T('AS', 'Air Squat', 'quadriceps', 'none', 'bodyweight_reps'),
  T('TB', 'T Bar Row', 'upper_back', 'plate', 'weight_reps', ['lats']),
  T('DR', 'Dumbbell Row', 'upper_back', 'dumbbell', 'weight_reps', ['lats']),
  T('CR', 'Seated Cable Row', 'upper_back', 'machine', 'weight_reps', ['lats']),
];
const templates = new Map(lib.map((t) => [t.id, t]));

describe('kit votes', () => {
  it('majority decides, your own vote wins for you, logging counts as has', () => {
    expect(tally({ a: 'has', b: 'missing', c: 'missing' }).state).toBe('missing');
    expect(tally({ a: 'has', b: 'missing', c: 'missing' }, {}, 'a').state).toBe('has');
    expect(tally({ b: 'missing' }, { x: '2026-12-01', y: '2026-12-02' })).toMatchObject({ state: 'has', has: 2, missing: 1, seen: 2 });
    expect(tally({}).state).toBe('unknown');
  });

  it('exercise knowledge beats equipment knowledge', () => {
    let k = emptyKit('g', 'Gym', 0, 0);
    k = vote(k, 'a', 'equipment', 'machine', 'missing');
    k = vote(k, 'a', 'exercise', 'HS', 'has', 'Hack Squat (Machine)');
    const v = kitView(k, 'me');
    expect(canDo(templates.get('LP')!, v)).toBe(false);
    expect(canDo(templates.get('HS')!, v)).toBe(true);
    expect(canDo(templates.get('AS')!, v)).toBe(true);
  });

  it('records swaps per person and summarises counts only', () => {
    let k = emptyKit('g', 'Gym', 0, 0);
    k = recordSwap(k, 'a', 'LP', 'Leg Press (Machine)', { id: 'HS', title: 'Hack Squat (Machine)' });
    k = recordSwap(k, 'b', 'LP', 'Leg Press (Machine)', { id: 'HS', title: 'Hack Squat (Machine)' });
    k = recordSwap(k, 'b', 'LP', 'Leg Press (Machine)', { id: 'GS', title: 'Goblet Squat' }); // b changed their mind
    k = recordSeen(k, 'c', [{ id: 'TB', title: 'T Bar Row' }], '2026-12-10');
    const s = publicSummary(k);
    expect(s.swaps.map((x) => [x.altTitle, x.people])).toEqual([['Hack Squat (Machine)', 1], ['Goblet Squat', 1]]);
    expect(s.contributors).toBe(3);
    expect(JSON.stringify(s)).not.toContain('"a"');
    k = recordSwap(k, 'a', 'LP', 'Leg Press (Machine)', null);
    expect(publicSummary(k).swaps).toHaveLength(1);
  });
});

describe('suggested swaps', () => {
  const originals = [{ id: 'LP', title: 'Leg Press (Machine)' }, { id: 'TB', title: 'T Bar Row' }];

  it('suggests only for what the gym can’t do, using kit it has', () => {
    const v = kitView(null, 'me', PRESETS.dumbbells.kit);
    const { suggestions } = suggestSwaps(originals, templates, v, null, {}, 'g');
    expect(suggestions.map((s) => [s.originalTitle, s.altTitle])).toEqual([['Leg Press (Machine)', 'Goblet Squat'], ['T Bar Row', 'Dumbbell Row']]);
  });

  it('prefers what people at this gym actually swap to', () => {
    let k = emptyKit('g', 'Gym', 0, 0);
    k = vote(k, 'a', 'exercise', 'LP', 'missing', 'Leg Press (Machine)');
    k = recordSwap(k, 'a', 'LP', 'Leg Press (Machine)', { id: 'BS', title: 'Squat (Barbell)' });
    k = recordSwap(k, 'b', 'LP', 'Leg Press (Machine)', { id: 'BS', title: 'Squat (Barbell)' });
    const { suggestions } = suggestSwaps(originals, templates, kitView(k, 'me'), k, {}, 'g');
    expect(suggestions[0]).toMatchObject({ altTitle: 'Squat (Barbell)', reason: '2 people do this here instead' });
  });

  it('gives two exercises different swaps when it can', () => {
    const two = [{ id: 'LP', title: 'Leg Press (Machine)' }, { id: 'HS', title: 'Hack Squat (Machine)' }];
    const { suggestions } = suggestSwaps(two, templates, kitView(null, 'me', PRESETS.dumbbells.kit), null, {}, 'g');
    expect(new Set(suggestions.map((s) => s.alt)).size).toBe(2);
  });

  it('falls back to bodyweight when there is no kit, and skips swaps you already set', () => {
    const v = kitView(null, 'me', PRESETS.bodyweight.kit);
    const { suggestions, unmatched } = suggestSwaps(originals, templates, v, null, { TB: { g: { templateId: 'DR', title: 'Dumbbell Row' } } }, 'g');
    expect(suggestions.map((s) => s.altTitle)).toEqual(['Air Squat']);
    expect(unmatched).toEqual([]);
  });
});

describe('estimated starting weights', () => {
  const set = (kg: number | null, reps = 8) => ({ type: 'normal' as const, weight_kg: kg, reps, distance_meters: null, duration_seconds: null, custom_metric: null });
  it('scales conservatively and rounds down', () => {
    const est = estimateSets([set(225), set(205)], templates.get('LP')!, templates.get('HS')!)!;
    expect(est.map((s) => s.weight_kg)).toEqual([102.5, 92.5]); // 225 x 1.3/2.4 x 0.85 = 103.6 -> 102.5
    const db = estimateSets([set(60)], templates.get('TB')!, templates.get('DR')!)!;
    expect(db[0].weight_kg).toBe(18); // 60 x 0.27/0.6 x 0.7 = 18.9 -> 18 per dumbbell (kit changed, so 70%)
  });
  it('gives up when there is no sound basis', () => {
    expect(estimateSets([set(100)], templates.get('LP')!, templates.get('AS')!)).toBeNull();
    expect(estimateSets([set(100)], { title: 'Mystery Machine', type: 'weight_reps', equipment: 'machine' }, templates.get('HS')!)).toBeNull();
  });
  it('planSwitch uses it and adds a note that never gets parked', () => {
    const r: Routine = {
      id: 'r', title: 'Legs', folder_id: null, updated_at: '', created_at: '',
      exercises: [{ index: 0, title: 'Leg Press (Machine)', notes: null, pinned_notes: [], exercise_template_id: 'LP', superset_id: null, rest_seconds: 120, sets: [{ index: 0, ...set(200) }] }],
    };
    const p = planSwitch(r, { targetGymId: 'g', alternates: { LP: { g: { templateId: 'HS', title: 'Hack Squat (Machine)' } } }, applied: [], parked: {}, templates });
    expect(p.body.exercises[0].sets[0].weight_kg).toBe(90); // 200 x 1.3/2.4 x 0.85 = 92.1 -> 90
    expect(p.body.exercises[0].pinned_notes[0].content.startsWith(NOTE_PREFIX)).toBe(true);
    const saved: Routine = { ...r, exercises: [{ ...r.exercises[0], title: 'Hack Squat (Machine)', exercise_template_id: 'HS', pinned_notes: p.body.exercises[0].pinned_notes.map((n) => ({ content: n.content })), sets: p.body.exercises[0].sets.map((s, i) => ({ index: i, ...s })) }] };
    const back = planSwitch(saved, { targetGymId: null, alternates: {}, applied: p.applied, parked: p.parked });
    expect(back.parked.HS.notes).toEqual([]);
  });
});

describe('post-workout check', () => {
  const w = (ids: [string, string][]): Workout => ({
    id: 'w1', title: 'Legs', routine_id: 'r', description: '', start_time: '2026-12-18T10:00:00Z', end_time: '2026-12-18T11:00:00Z', updated_at: '', created_at: '',
    exercises: ids.map(([id, title], index) => ({ index, title, notes: null, exercise_template_id: id, superset_id: null, sets: [] })),
  });
  const applied = [{ original: 'LP', originalTitle: 'Leg Press (Machine)', alt: 'HS', altTitle: 'Hack Squat (Machine)' }];
  const gym = { id: 'g', name: 'Island gym' };
  it('flags doing the original, or something else for the same muscle', () => {
    expect(reviewWorkout(w([['HS', 'Hack Squat (Machine)']]), applied, ['HS'], templates, gym)).toEqual([]);
    expect(reviewWorkout(w([['LP', 'Leg Press (Machine)']]), applied, ['HS'], templates, gym)[0].kind).toBe('did-original');
    const other = reviewWorkout(w([['BS', 'Squat (Barbell)']]), applied, ['HS'], templates, gym)[0];
    expect(other).toMatchObject({ kind: 'did-other', didTitle: 'Squat (Barbell)', gymName: 'Island gym' });
  });
  it('verifies Hevy’s webhook signature', () => {
    const raw = '{"type":"workout.created"}';
    const sig = 'sha256=' + createHmac('sha256', 'shh').update(raw).digest('hex');
    expect(signatureOk(raw, sig, 'shh')).toBe(true);
    expect(signatureOk(raw, sig, 'other')).toBe(false);
    expect(signatureOk(raw, null, 'shh')).toBe(false);
  });
});
