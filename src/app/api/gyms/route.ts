import { NextRequest, NextResponse } from 'next/server';
import { withoutGym } from '@/lib/gyms';
import { ensurePublicGym, getKit } from '@/lib/publicdb';
import { randomToken } from '@/lib/session';
import { switchGym } from '@/lib/switch';
import { currentUser, loadUser, publicUser, saveUser, unauthorized } from '@/lib/user';

/** Body: { name, lat, lng, radiusM, osm?, publicId? } — links to (or creates) the shared gym. */
export async function POST(req: NextRequest) {
  const u = await currentUser(req);
  if (!u) return unauthorized();
  const b = await req.json().catch(() => null);
  const name = String(b?.name ?? '').trim().slice(0, 80);
  const lat = Number(b?.lat);
  const lng = Number(b?.lng);
  const radiusM = Math.min(1000, Math.max(50, Number(b?.radiusM) || 150));
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
    return NextResponse.json({ error: 'Give the gym a name and a location.' }, { status: 400 });

  let publicId: string | null = null;
  if (b?.publicId && (await getKit(String(b.publicId)))) publicId = String(b.publicId);
  else if (u.shareKit !== false) publicId = (await ensurePublicGym({ name, lat, lng, osm: b?.osm ? String(b.osm).slice(0, 24) : null })).id;

  const next = { ...u, gyms: [...u.gyms, { id: randomToken(6), name, lat, lng, radiusM, publicId }] };
  await saveUser(next);
  return NextResponse.json({ user: publicUser(next) });
}

export async function DELETE(req: NextRequest) {
  let u = await currentUser(req);
  if (!u) return unauthorized();
  const id = new URL(req.url).searchParams.get('id');
  if (!id || !u.gyms.some((g) => g.id === id)) return NextResponse.json({ error: 'Unknown gym' }, { status: 404 });
  if (u.activeGymId === id) {
    await switchGym(u, null); // put routines back before the gym disappears
    u = (await loadUser(u.id))!;
  }
  const next = withoutGym(u, id);
  await saveUser(next);
  return NextResponse.json({ user: publicUser(next) });
}
