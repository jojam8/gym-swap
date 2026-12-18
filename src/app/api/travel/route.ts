import { NextRequest, NextResponse } from 'next/server';
import { expireTravel, routinesAndTemplates, suggestionsFor, withSwaps } from '@/lib/gyms';
import { PRESETS } from '@/lib/kit';
import { randomToken } from '@/lib/session';
import { switchGym } from '@/lib/switch';
import { currentUser, loadUser, publicUser, saveUser, unauthorized } from '@/lib/user';

/** Body: { preset, days } — makes a temporary gym, picks swaps for it and switches to it. */
export async function POST(req: NextRequest) {
  let u = await currentUser(req);
  if (!u) return unauthorized();
  const b = await req.json().catch(() => null);
  const preset = PRESETS[String(b?.preset)] ? String(b.preset) : null;
  const days = Math.min(60, Math.max(1, Math.round(Number(b?.days) || 7)));
  if (!preset) return NextResponse.json({ error: 'Pick a kind of gym' }, { status: 400 });
  u = await expireTravel(u, true); // one trip at a time

  const until = new Date(Date.now() + days * 86_400_000).toISOString();
  const gym = { id: randomToken(6), name: 'Travel', lat: 0, lng: 0, radiusM: 0, publicId: null, travel: { until, returnTo: u.activeGymId, preset } };
  u = { ...u, gyms: [...u.gyms, gym], privateKit: { ...(u.privateKit ?? {}), [gym.id]: PRESETS[preset].kit } };
  await saveUser(u);

  const { routines, templates, user } = await routinesAndTemplates(u);
  const { suggestions, unmatched } = await suggestionsFor(user, gym, routines, templates);
  await saveUser(withSwaps(user, gym.id, suggestions));
  const r = await switchGym((await loadUser(u.id))!, gym.id);
  return NextResponse.json({ summary: r.summary, unmatched, user: publicUser((await loadUser(u.id))!) });
}

/** Ends the trip now and switches back. */
export async function DELETE(req: NextRequest) {
  const u = await currentUser(req);
  if (!u) return unauthorized();
  const next = await expireTravel(u, true);
  return NextResponse.json({ user: publicUser(next) });
}
