// GET /api/quest/me — 로그인한 사람의 역할·프로필과 다음에 갈 단계
import { NextRequest, NextResponse } from 'next/server';
import { questAuth, serverError } from '@/lib/quest/auth';
import { isQuestDevMode } from '@/lib/quest/store';
import { nextStep } from '@/lib/quest/types';
import { studentNoOf } from '@/lib/quest/account';

export async function GET(req: NextRequest) {
  const auth = await questAuth(req);
  if (!auth.ok) return auth.response;
  try {
    const [profile, purpose] = await Promise.all([
      auth.store.getProfile(auth.userId),
      auth.store.getPurpose(auth.userId),
    ]);
    const studentNo = studentNoOf(auth.email);
    return NextResponse.json({
      // 학번 계정의 내부 주소는 화면에 내보내지 않는다
      user: { id: auth.userId, email: studentNo ? null : auth.email, studentNo },
      role: auth.role,
      profile,
      purpose,
      step: nextStep(profile, purpose),
      devMode: isQuestDevMode(),
    });
  } catch (e) {
    return serverError(e);
  }
}
