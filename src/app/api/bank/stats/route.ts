// GET /api/bank/stats — 시험별·과목별 현황
import { NextRequest, NextResponse } from 'next/server';
import { bankAuth, serverError } from '@/lib/bank/auth';
import { computeStats } from '@/lib/bank/stats';

export async function GET(req: NextRequest) {
  const auth = await bankAuth(req);
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json(computeStats(await auth.store.light()));
  } catch (e) {
    return serverError(e);
  }
}
