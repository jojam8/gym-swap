import type { Gym } from './types';

export function distanceM(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6_371_000;
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = (bLng - aLng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Closest saved gym whose radius contains the point, or null. */
export function gymAt(lat: number, lng: number, gyms: Gym[]): Gym | null {
  let best: Gym | null = null;
  let bestD = Infinity;
  for (const g of gyms) {
    if (!g.radiusM) continue; // travel and sample gyms have no location
    const d = distanceM(lat, lng, g.lat, g.lng);
    if (d <= g.radiusM && d < bestD) [best, bestD] = [g, d];
  }
  return best;
}
