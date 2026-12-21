// GET /api/quest/careers — 내 학과에 맞춘 진로 선택지. 자료가 없는 학과는 빈 목록(직접 적기).
import { NextRequest, NextResponse } from 'next/server';
import { questAuth, serverError } from '@/lib/quest/auth';
import { careersOf } from '@/lib/quest/careers';

export async function GET(req: NextRequest) {
  const auth = await questAuth(req);
  if (!auth.ok) return auth.response;
  try {
    const profile = await auth.store.getProfile(auth.userId);
    if (!profile) return NextResponse.json({ error: '프로필을 먼저 적어 주세요' }, { status: 409 });
    return NextResponse.json({ department: profile.department, careers: careersOf(profile.department) });
  } catch (e) {
    return serverError(e);
  }
}
