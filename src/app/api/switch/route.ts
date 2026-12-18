import { NextRequest, NextResponse } from 'next/server';
import { switchGym } from '@/lib/switch';
import { currentUser, loadUser, publicUser, unauthorized } from '@/lib/user';

/** In-app gym picker. Body: { gymId: string | null } (null = original routines) */
export async function POST(req: NextRequest) {
  const u = await currentUser(req);
  if (!u) return unauthorized();
  const b = await req.json().catch(() => ({}));
  const gymId = b?.gymId ? String(b.gymId) : null;
  try {
    const result = await switchGym(u, gymId);
    return NextResponse.json({ result, user: publicUser((await loadUser(u.id))!) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Switch failed' }, { status: 500 });
  }
}
