// QuestAI API 공통: 로그인한 사람만 쓸 수 있다. 개발 모드에서는 로그인 없이 통과한다.
import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser, isTeacher } from '@/lib/teacher';
import { getQuestStore, isQuestDevMode, type QuestStore } from './store';
import type { QuestRole } from './types';

export type QuestAuth =
  | { ok: true; userId: string; email: string | null; role: QuestRole; store: QuestStore }
  | { ok: false; response: NextResponse };

export async function questAuth(req: NextRequest): Promise<QuestAuth> {
  if (isQuestDevMode()) {
    return { ok: true, userId: 'dev', email: null, role: 'student', store: getQuestStore() };
  }
  const { user } = await getAuthUser(req);
  if (!user) return { ok: false, response: NextResponse.json({ error: '로그인이 필요합니다' }, { status: 401 }) };
  return {
    ok: true,
    userId: user.id,
    email: user.email ?? null,
    role: isTeacher(user) ? 'teacher' : 'student',
    store: getQuestStore(),
  };
}

export function serverError(e: unknown): NextResponse {
  console.error('quest API 오류:', e);
  return NextResponse.json({ error: '서버에서 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요' }, { status: 500 });
}
