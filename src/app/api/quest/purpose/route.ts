// PUT /api/quest/purpose — 진로 목적 저장. 고른 진로(또는 직접 적은 진로), 목적 한 줄, 이유.
// { undecided: true } 를 보내면 "아직 모르겠어요"로 넘어간다.
import { NextRequest, NextResponse } from 'next/server';
import { questAuth, serverError } from '@/lib/quest/auth';
import { careersOf } from '@/lib/quest/careers';
import { nextStep, parsePurpose } from '@/lib/quest/types';

export async function PUT(req: NextRequest) {
  const auth = await questAuth(req);
  if (!auth.ok) return auth.response;
  const raw = await req.json().catch(() => null);
  try {
    const profile = await auth.store.getProfile(auth.userId);
    if (!profile) return NextResponse.json({ error: '프로필을 먼저 적어 주세요' }, { status: 409 });
    const parsed = parsePurpose(raw, careersOf(profile.department));
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const purpose = await auth.store.savePurpose(auth.userId, parsed.value);
    return NextResponse.json({ purpose, step: nextStep(profile, purpose) });
  } catch (e) {
    return serverError(e);
  }
}
