import { NextRequest, NextResponse } from 'next/server';
import { currentUser, publicUser, saveUser, unauthorized } from '@/lib/user';

/** Body: { shareKit: boolean } */
export async function PUT(req: NextRequest) {
  const u = await currentUser(req);
  if (!u) return unauthorized();
  const b = await req.json().catch(() => null);
  const next = { ...u, shareKit: b?.shareKit !== false };
  await saveUser(next);
  return NextResponse.json({ user: publicUser(next) });
}
