// PUT /api/quest/profile — 내 프로필(이름·학과·학년·진로 고민 정도) 저장
import { NextRequest, NextResponse } from 'next/server';
import { questAuth, serverError } from '@/lib/quest/auth';
import { nextStep, parseProfile } from '@/lib/quest/types';

export async function PUT(req: NextRequest) {
  const auth = await questAuth(req);
  if (!auth.ok) return auth.response;
  const parsed = parseProfile(await req.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    const profile = await auth.store.saveProfile(auth.userId, parsed.value);
    const purpose = await auth.store.getPurpose(auth.userId);
    return NextResponse.json({ profile, step: nextStep(profile, purpose) });
  } catch (e) {
    return serverError(e);
  }
}
