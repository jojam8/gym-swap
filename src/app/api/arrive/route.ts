import { NextRequest, NextResponse } from 'next/server';
import { gymAt } from '@/lib/geo';
import { switchGym } from '@/lib/switch';
import { currentUser } from '@/lib/user';

/**
 * Called by the iPhone Shortcut (Bearer <shortcut token>) or the app.
 * Body: { gymId } for a per-gym arrival automation, or { lat, lng } to detect the gym.
 * Replies in plain text so the Shortcut can show it as a notification.
 */
export async function POST(req: NextRequest) {
  const u = await currentUser(req, { allowShortcut: true });
  if (!u) return new NextResponse('Not connected: open Gym Swap and copy your Shortcut again.', { status: 401 });
  const b = await req.json().catch(() => ({}));

  let gymId: string | null = b?.gymId ? String(b.gymId) : null;
  if (!gymId && b?.lat != null && b?.lng != null) {
    const g = gymAt(Number(b.lat), Number(b.lng), u.gyms);
    if (!g) return new NextResponse('Not at a saved gym, so routines are unchanged.');
    gymId = g.id;
  }
  if (!gymId) return new NextResponse('Send a gymId or lat/lng.', { status: 400 });
  if (!u.gyms.some((g) => g.id === gymId)) return new NextResponse('Unknown gym.', { status: 404 });

  try {
    const r = await switchGym(u, gymId);
    return new NextResponse(r.summary);
  } catch (e) {
    return new NextResponse(`Gym Swap failed: ${e instanceof Error ? e.message : 'error'}`, { status: 500 });
  }
}
