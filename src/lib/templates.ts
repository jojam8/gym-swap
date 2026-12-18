// Exercise library per user (Hevy's built-ins plus their custom ones), cached for a day.
import type { Hevy } from './hevy';
import { getJSON, setJSON } from './store';
import type { ExerciseTemplate } from './types';

const DAY = 86_400_000;

export async function templatesFor(hevy: Hevy, userId: string, refresh = false): Promise<ExerciseTemplate[]> {
  const key = `templates/${userId}`;
  const cached = await getJSON<{ at: number; list: ExerciseTemplate[] }>(key);
  if (cached && !refresh && Date.now() - cached.at < DAY) return cached.list;
  const list = await hevy.templates();
  await setJSON(key, { at: Date.now(), list });
  return list;
}

export const templateMap = (list: ExerciseTemplate[]) => new Map(list.map((t) => [t.id, t]));
