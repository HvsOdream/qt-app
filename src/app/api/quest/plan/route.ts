// GET  /api/quest/plan — 저장된 계획. 프로필·목적이 바뀌어 낡았으면 stale: true
// POST /api/quest/plan — 계획 만들기. 근거(학과·학년·목적)가 그대로면 저장된 것을 돌려주고 AI를 다시 부르지 않는다.
import { NextRequest, NextResponse } from 'next/server';
import { questAuth, serverError, type QuestAuth } from '@/lib/quest/auth';
import { getReasonWriter } from '@/lib/quest/ai';
import { careersOf } from '@/lib/quest/careers';
import { aiInput, applyReasons, basisOf, pickSteps } from '@/lib/quest/plan';

async function context(auth: Extract<QuestAuth, { ok: true }>) {
  const [profile, purpose, plan] = await Promise.all([
    auth.store.getProfile(auth.userId),
    auth.store.getPurpose(auth.userId),
    auth.store.getPlan(auth.userId),
  ]);
  return { profile, purpose, plan };
}
const NOT_READY = () => NextResponse.json({ error: '프로필과 진로 목적을 먼저 정해 주세요' }, { status: 409 });

export async function GET(req: NextRequest) {
  const auth = await questAuth(req);
  if (!auth.ok) return auth.response;
  try {
    const { profile, purpose, plan } = await context(auth);
    if (!profile || !purpose) return NOT_READY();
    return NextResponse.json({ plan, stale: !!plan && plan.basis !== basisOf(profile, purpose) });
  } catch (e) {
    return serverError(e);
  }
}

export async function POST(req: NextRequest) {
  const auth = await questAuth(req);
  if (!auth.ok) return auth.response;
  try {
    const { profile, purpose, plan } = await context(auth);
    if (!profile || !purpose) return NOT_READY();
    const basis = basisOf(profile, purpose);
    if (plan && plan.basis === basis) return NextResponse.json({ plan, reused: true });

    const career = careersOf(profile.department).find((c) => c.id === purpose.career_id) ?? null;
    const picked = pickSteps(profile, purpose, career);
    const reasons = await getReasonWriter()(aiInput(profile, purpose, career, picked), picked.length);
    const { steps, applied } = applyReasons(picked, reasons);
    const saved = await auth.store.savePlan(auth.userId, { steps, basis, ai_written: applied });
    return NextResponse.json({ plan: saved, reused: false });
  } catch (e) {
    return serverError(e);
  }
}
