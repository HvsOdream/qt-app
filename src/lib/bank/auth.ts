// 은행 API 공통: 교수자만 쓸 수 있다. 개발 모드에서는 로그인 없이 통과한다.
import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser, isTeacher } from '@/lib/teacher';
import { getBankStore, isBankDevMode, type BankStore } from './store';

export type BankAuth =
  | { ok: true; userId: string; store: BankStore }
  | { ok: false; response: NextResponse };

export async function bankAuth(req: NextRequest): Promise<BankAuth> {
  if (isBankDevMode()) return { ok: true, userId: 'dev', store: getBankStore() };
  const { user } = await getAuthUser(req);
  if (!user) return { ok: false, response: NextResponse.json({ error: '로그인이 필요합니다' }, { status: 401 }) };
  if (!isTeacher(user)) {
    return { ok: false, response: NextResponse.json({ error: '교수자 계정이 아닙니다' }, { status: 403 }) };
  }
  return { ok: true, userId: user.id, store: getBankStore() };
}

export function serverError(e: unknown): NextResponse {
  const message = e instanceof Error ? e.message : '서버 오류가 발생했습니다';
  console.error('bank API 오류:', e);
  return NextResponse.json({ error: message }, { status: 500 });
}
