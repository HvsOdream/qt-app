// GET /api/quest/aice/next — AICE 분석 실습의 유형별 진행 상황과 다음 문제(정답 제외)
import { NextRequest, NextResponse } from 'next/server';
import { questAuth, serverError } from '@/lib/quest/auth';
import { AICE_TRACK, stateOf } from '@/lib/quest/aice/view';

export async function GET(req: NextRequest) {
  const auth = await questAuth(req);
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json(stateOf(await auth.store.getSkillProgress(auth.userId, AICE_TRACK)));
  } catch (e) {
    return serverError(e);
  }
}
