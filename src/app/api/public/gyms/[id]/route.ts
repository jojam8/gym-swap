import { NextRequest, NextResponse } from 'next/server';
import { publicSummary } from '@/lib/kit';
import { getKit } from '@/lib/publicdb';

export const dynamic = 'force-dynamic';

/** Public: one gym's shared kit list and popular swaps. Counts only, no people. */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const kit = await getKit(id);
  if (!kit) return NextResponse.json({ error: 'No such gym' }, { status: 404 });
  return NextResponse.json(publicSummary(kit), { headers: { 'access-control-allow-origin': '*' } });
}
