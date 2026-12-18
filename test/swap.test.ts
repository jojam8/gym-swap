import { describe, expect, it } from 'vitest';
import { planNeedsHistory, planSwitch, setsFromHistory } from '../src/lib/swap';
import { gymAt } from '../src/lib/geo';
import type { Alternates, Routine } from '../src/lib/types';

// Trimmed from Joe's real "Legs" routine
const legs: Routine = {
  id: 'r-legs',
  title: 'Legs',
  folder_id: null,
  updated_at: '2026-11-18T04:11:39.219Z',
  created_at: '2024-05-04T13:00:14.923Z',
  exercises: [
    {
      index: 0, title: 'Leg Press (Machine)', notes: 'total weight ',
      pinned_notes: [{ id: 'n1', content: 'total weight ', created_at: '2026-08-26T15:39:45.920Z' }],
      exercise_template_id: 'C7973E0E', superset_id: null, rest_seconds: 165,
      sets: [
        { index: 0, type: 'warmup', weight_kg: 75, reps: 12, distance_meters: null, duration_seconds: null, custom_metric: null },
        { index: 1, type: 'normal', weight_kg: 225, reps: 6, distance_meters: null, duration_seconds: null, custom_metric: null },
      ],
    },
    {
      index: 1, title: 'Leg Extension (Machine)', notes: null, pinned_notes: [],
      exercise_template_id: '75A4F6C4', superset_id: null, rest_seconds: 165,
      sets: [{ index: 0, type: 'normal', weight_kg: 86, reps: 10, distance_meters: null, duration_seconds: null, custom_metric: null }],
    },
    {
      index: 2, title: 'Seated Leg Curl (Machine)', notes: null, pinned_notes: [],
      exercise_template_id: '11A123F3', superset_id: null, rest_seconds: 165,
      sets: [{ index: 0, type: 'normal', weight_kg: 55, reps: 12, distance_meters: null, duration_seconds: null, custom_metric: null }],
    },
  ],
};

const alternates: Alternates = {
  C7973E0E: {
    iow: { templateId: 'HACK', title: 'Hack Squat (Machine)' },
    home: { templateId: 'GOBLET', title: 'Goblet Squat' },
  },
  '11A123F3': { iow: { templateId: 'LYING', title: 'Lying Leg Curl (Machine)' } },
};

/** Applies a plan's body back onto a routine, as Hevy would after the PUT. */
const asSaved = (r: Routine, plan: ReturnType<typeof planSwitch>, titles: Record<string, string>): Routine => ({
  ...r,
  exercises: plan.body.exercises.map((e, index) => ({
    index,
    title: titles[e.exercise_template_id] ?? r.exercises.find((x) => x.exercise_template_id === e.exercise_template_id)!.title,
    notes: e.pinned_notes[0]?.content ?? null,
    pinned_notes: e.pinned_notes.map((n) => ({ content: n.content })),
    exercise_template_id: e.exercise_template_id,
    superset_id: e.superset_id,
    rest_seconds: e.rest_seconds,
    sets: e.sets.map((s, i) => ({ index: i, ...s })),
  })),
});
const titles = { HACK: 'Hack Squat (Machine)', LYING: 'Lying Leg Curl (Machine)', GOBLET: 'Goblet Squat', C7973E0E: 'Leg Press (Machine)', '11A123F3': 'Seated Leg Curl (Machine)' };

describe('planSwitch', () => {
  const history = { HACK: [{ type: 'normal' as const, weight_kg: 100, reps: 8, distance_meters: null, duration_seconds: null, custom_metric: null }], LYING: null };
  const toIow = planSwitch(legs, { targetGymId: 'iow', alternates, applied: [], parked: {}, history });

  it('swaps the exercises that have an alternate at this gym, in place', () => {
    expect(toIow.changed).toBe(true);
    expect(toIow.body.exercises.map((e) => e.exercise_template_id)).toEqual(['HACK', '75A4F6C4', 'LYING']);
    expect(toIow.changes).toEqual([
      { from: 'Leg Press (Machine)', to: 'Hack Squat (Machine)' },
      { from: 'Seated Leg Curl (Machine)', to: 'Lying Leg Curl (Machine)' },
    ]);
  });

  it('uses your last logged sets for the new exercise, or blank weights if never done', () => {
    expect(toIow.body.exercises[0].sets).toEqual(history.HACK);
    expect(toIow.body.exercises[2].sets[0]).toMatchObject({ weight_kg: null, reps: 12 });
  });

  it('keeps notes on untouched exercises and parks the swapped-out ones', () => {
    expect(toIow.body.exercises[0].pinned_notes).toEqual([]); // "total weight" belongs to leg press
    expect(toIow.parked.C7973E0E.notes).toEqual(['total weight ']);
    expect(toIow.parked.C7973E0E.sets[1].weight_kg).toBe(225);
    expect(toIow.body.exercises[1].sets[0].weight_kg).toBe(86);
    expect(toIow.body.exercises[1].rest_seconds).toBe(165);
  });

  it('switching back restores the original weights and notes, and remembers the alternate', () => {
    const saved = asSaved(legs, toIow, titles);
    saved.exercises[0].sets[0].weight_kg = 110; // you progressed on hack squat at the IoW gym
    const back = planSwitch(saved, { targetGymId: null, alternates, applied: toIow.applied, parked: toIow.parked });
    expect(back.body.exercises.map((e) => e.exercise_template_id)).toEqual(['C7973E0E', '75A4F6C4', '11A123F3']);
    expect(back.body.exercises[0].sets[1].weight_kg).toBe(225);
    expect(back.body.exercises[0].pinned_notes).toEqual([{ content: 'total weight ' }]);
    expect(back.parked.HACK.sets[0].weight_kg).toBe(110);
    expect(back.applied).toEqual([]);

    // next visit to the IoW gym picks up the 110 kg
    const again = planSwitch(asSaved(legs, back, titles), { targetGymId: 'iow', alternates, applied: [], parked: { ...toIow.parked, ...back.parked } });
    expect(again.body.exercises[0].sets[0].weight_kg).toBe(110);
  });

  it('moves straight from one gym to another', () => {
    const saved = asSaved(legs, toIow, titles);
    const toHome = planSwitch(saved, { targetGymId: 'home', alternates, applied: toIow.applied, parked: toIow.parked });
    expect(toHome.body.exercises.map((e) => e.exercise_template_id)).toEqual(['GOBLET', '75A4F6C4', '11A123F3']);
    expect(toHome.applied.map((a) => a.alt)).toEqual(['GOBLET']);
  });

  it('does nothing when already set up for this gym', () => {
    const saved = asSaved(legs, toIow, titles);
    const same = planSwitch(saved, { targetGymId: 'iow', alternates, applied: toIow.applied, parked: toIow.parked });
    expect(same.changed).toBe(false);
  });

  it('skips an alternate that is already in the routine', () => {
    const alt: Alternates = { C7973E0E: { g: { templateId: '75A4F6C4', title: 'Leg Extension (Machine)' } } };
    const p = planSwitch(legs, { targetGymId: 'g', alternates: alt, applied: [], parked: {} });
    expect(p.changed).toBe(false);
  });

  it('asks for history only for alternates with nothing parked', () => {
    expect(planNeedsHistory(legs, 'iow', alternates, {}, []).sort()).toEqual(['HACK', 'LYING']);
    expect(planNeedsHistory(legs, 'iow', alternates, { HACK: { sets: [], notes: [] } }, [])).toEqual(['LYING']);
    expect(planNeedsHistory(legs, null, alternates, {}, [])).toEqual([]);
  });
});

describe('setsFromHistory', () => {
  it('takes the most recent workout only', () => {
    const h = (w: string, t: string, kg: number) => ({
      workout_id: w, workout_title: '', workout_start_time: t, workout_end_time: t, exercise_template_id: 'X',
      weight_kg: kg, reps: 8, distance_meters: null, duration_seconds: null, rpe: null, custom_metric: null, set_type: 'normal' as const,
    });
    const sets = setsFromHistory([h('a', '2026-11-01', 50), h('b', '2026-12-01', 55), h('b', '2026-12-01', 57.5)]);
    expect(sets!.map((s) => s.weight_kg)).toEqual([55, 57.5]);
    expect(setsFromHistory([])).toBeNull();
  });
});

describe('gymAt', () => {
  const gyms = [
    { id: 'uni', name: 'Exeter uni', lat: 50.7365, lng: -3.5345, radiusM: 150 },
    { id: 'iow', name: 'Island gym', lat: 50.70, lng: -1.30, radiusM: 150 },
  ];
  it('finds the gym you are inside', () => {
    expect(gymAt(50.7366, -3.5346, gyms)?.id).toBe('uni');
    expect(gymAt(50.6, -3.5, gyms)).toBeNull();
  });
});
