// The public gym database: shared kit lists anyone can read, built from everyone's
// votes, logged workouts and swaps. Stored anonymously (hashed voter ids).
import { createHash, randomBytes } from 'node:crypto';
import { distanceM } from './geo';
import { emptyKit, type PublicKit } from './kit';
import { getJSON, setJSON } from './store';

export interface GymIndexEntry {
  id: string;
  name: string;
  lat: number;
  lng: number;
  osm?: string | null;
}

const INDEX = 'pgyms';
const kitKey = (id: string) => `kit/${id}`;

/** Anonymous, stable id for a user in the public data. Not reversible without the server secret. */
export function voterId(userId: string): string {
  return createHash('sha256').update(`${process.env.SESSION_SECRET ?? ''}:${userId}`).digest('base64url').slice(0, 16);
}

export const listGyms = async () => (await getJSON<GymIndexEntry[]>(INDEX)) ?? [];
export const getKit = (id: string) => getJSON<PublicKit>(kitKey(id));
export const saveKit = (kit: PublicKit) => setJSON(kitKey(kit.id), kit);

export async function nearbyGyms(lat: number, lng: number, withinM = 2000, limit = 8) {
  return (await listGyms())
    .map((g) => ({ ...g, distanceM: Math.round(distanceM(lat, lng, g.lat, g.lng)) }))
    .filter((g) => g.distanceM <= withinM)
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, limit);
}

export async function searchGyms(q: string, limit = 20) {
  const s = q.trim().toLowerCase();
  const all = await listGyms();
  return (s ? all.filter((g) => g.name.toLowerCase().includes(s)) : all).slice(0, limit);
}

/**
 * Finds or creates the shared gym for a place. OpenStreetMap places match by id;
 * "where I'm standing" matches any shared gym within 120 m.
 */
export async function ensurePublicGym(p: { name: string; lat: number; lng: number; osm?: string | null }): Promise<GymIndexEntry> {
  const index = await listGyms();
  const found = p.osm
    ? index.find((g) => g.osm === p.osm)
    : index.find((g) => distanceM(p.lat, p.lng, g.lat, g.lng) <= 120);
  if (found) return found;
  const entry: GymIndexEntry = {
    id: p.osm ? `osm-${p.osm}` : `gs-${randomBytes(5).toString('hex')}`,
    name: p.name.slice(0, 80),
    lat: Math.round(p.lat * 1e5) / 1e5,
    lng: Math.round(p.lng * 1e5) / 1e5,
    osm: p.osm ?? null,
  };
  await setJSON(INDEX, [...index, entry]);
  await saveKit(emptyKit(entry.id, entry.name, entry.lat, entry.lng, entry.osm));
  return entry;
}

/** Read-modify-write one gym's kit. */
export async function updateKit(id: string, fn: (k: PublicKit) => PublicKit): Promise<PublicKit | null> {
  const kit = await getKit(id);
  if (!kit) return null;
  const next = fn(kit);
  await saveKit(next);
  return next;
}
