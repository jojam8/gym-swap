import { NextRequest, NextResponse } from 'next/server';
import { hevyFor } from '@/lib/hevy';
import { currentUser, saveUser, unauthorized } from '@/lib/user';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const u = await currentUser(req);
  if (!u) return unauthorized();
  const hevy = hevyFor(u);
  const routines = await hevy.routines();
  if (hevy.user !== u) await saveUser(hevy.user);
  return NextResponse.json({ routines });
}
