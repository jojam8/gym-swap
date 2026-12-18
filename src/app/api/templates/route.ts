import { NextRequest, NextResponse } from 'next/server';
import { hevyFor } from '@/lib/hevy';
import { getJSON, setJSON } from '@/lib/store';
import { currentUser, saveUser, unauthorized } from '@/lib/user';
import type { ExerciseTemplate } from '@/lib/types';

export const dynamic = 'force-dynamic';
const DAY = 86_400_000;

export async function GET(req: NextRequest) {
  const u = await currentUser(req);
  if (!u) return unauthorized();
  const key = `templates/${u.id}`;
  const cached = await getJSON<{ at: number; list: ExerciseTemplate[] }>(key);
  const refresh = new URL(req.url).searchParams.has('refresh');
  if (cached && !refresh && Date.now() - cached.at < DAY) return NextResponse.json({ templates: cached.list });
  const hevy = hevyFor(u);
  const list = await hevy.templates();
  await setJSON(key, { at: Date.now(), list });
  if (hevy.user !== u) await saveUser(hevy.user);
  return NextResponse.json({ templates: list });
}
