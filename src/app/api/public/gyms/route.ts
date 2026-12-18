import { NextRequest, NextResponse } from 'next/server';
import { nearbyGyms, searchGyms } from '@/lib/publicdb';

export const dynamic = 'force-dynamic';

/** Public: ?lat=&lng= for gyms near a point, or ?q= to search by name. No sign-in needed. */
export async function GET(req: NextRequest) {
  const p = new URL(req.url).searchParams;
  const lat = Number(p.get('lat'));
  const lng = Number(p.get('lng'));
  const gyms = p.has('lat') && Number.isFinite(lat) && Number.isFinite(lng) ? await nearbyGyms(lat, lng) : await searchGyms(p.get('q') ?? '');
  return NextResponse.json({ gyms }, { headers: { 'access-control-allow-origin': '*' } });
}
