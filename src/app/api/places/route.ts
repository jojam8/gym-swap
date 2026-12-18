import { NextRequest, NextResponse } from 'next/server';
import { currentUser, unauthorized } from '@/lib/user';

// OpenStreetMap Nominatim search (free; max 1 request/second, needs a User-Agent).
export async function GET(req: NextRequest) {
  if (!(await currentUser(req))) return unauthorized();
  const q = new URL(req.url).searchParams.get('q')?.trim();
  if (!q || q.length < 3) return NextResponse.json({ places: [] });
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('q', q);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('limit', '6');
  url.searchParams.set('countrycodes', process.env.PLACES_COUNTRY ?? 'gb');
  const res = await fetch(url, { headers: { 'user-agent': `GymSwapForHevy/0.1 (${process.env.APP_URL ?? 'dev'})` } });
  if (!res.ok) return NextResponse.json({ places: [], error: 'Place search unavailable' }, { status: 502 });
  const rows = (await res.json()) as { display_name: string; name?: string; lat: string; lon: string; osm_type?: string; osm_id?: number }[];
  return NextResponse.json({
    places: rows.map((r) => ({ name: r.name || r.display_name.split(',')[0], address: r.display_name, lat: Number(r.lat), lng: Number(r.lon), osm: r.osm_type && r.osm_id ? `${r.osm_type.charAt(0)}${r.osm_id}` : null })),
  });
}
