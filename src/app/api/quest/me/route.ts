// GET /api/quest/me — 로그인한 사람의 역할·프로필과 다음에 갈 단계
import { NextRequest, NextResponse } from 'next/server';
import { questAuth, serverError } from '@/lib/quest/auth';
import { isQuestDevMode } from '@/lib/quest/store';
import { nextStep } from '@/lib/quest/types';

export async function GET(req: NextRequest) {
  const auth = await questAuth(req);
  if (!auth.ok) return auth.response;
  try {
    const profile = await auth.store.getProfile(auth.userId);
    return NextResponse.json({
      user: { id: auth.userId, email: auth.email },
      role: auth.role,
      profile,
      step: nextStep(profile),
      devMode: isQuestDevMode(),
    });
  } catch (e) {
    return serverError(e);
  }
}
