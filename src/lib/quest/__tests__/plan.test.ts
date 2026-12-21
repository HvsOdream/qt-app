// AI 맞춤 계획: 걸음은 규칙으로, 이유는 AI로. AI가 없어도 계획은 나온다.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { PUT as profilePUT } from '@/app/api/quest/profile/route';
import { PUT as purposePUT } from '@/app/api/quest/purpose/route';
import { GET as planGET, POST as planPOST } from '@/app/api/quest/plan/route';
import { getMemoryStore } from '../store';
import { setReasonWriter } from '../ai';
import { CERT_TRACKS, certFor } from '../config';
import { applyReasons, type PlanStep } from '../plan';

const req = (path: string, method = 'GET', body?: unknown) =>
  new NextRequest(`http://test${path}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });
const profile = (department: string, grade = 1) =>
  profilePUT(req('/api/quest/profile', 'PUT', { name: '서연', department, grade, career_clarity: 'exploring' }));
const purpose = (body: unknown) => purposePUT(req('/api/quest/purpose', 'PUT', body));
const make = async () => (await planPOST(req('/api/quest/plan', 'POST'))).json();

let calls: unknown[] = [];
beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv('QUEST_DEV_MODE', '1');
  vi.stubEnv('CLAUDE_API_KEY', '');
  const store = getMemoryStore();
  store.profiles.clear(); store.purposes.clear(); store.plans.clear();
  calls = [];
  setReasonWriter(async (input) => { calls.push(input); return null; });
});
afterEach(() => setReasonWriter(undefined));

describe('걸음 고르기', () => {
  it('프로필과 목적이 없으면 만들지 않는다', async () => {
    expect((await planPOST(req('/api/quest/plan', 'POST'))).status).toBe(409);
    await profile('AI게임융합학과');
    expect((await planGET(req('/api/quest/plan'))).status).toBe(409);
  });
  it('진로 자료가 있으면 자격증 → 학년에 맞는 핵심 교과목 → 포트폴리오', async () => {
    await profile('AI게임융합학과', 2);
    await purpose({ career_id: 'gplan' });
    const { plan } = await make();
    expect(plan.steps.map((s: PlanStep) => s.kind)).toEqual(['cert', 'course', 'portfolio']);
    expect(plan.steps[0].title).toContain('컴퓨터활용능력 2급 필기');
    expect(plan.steps[0].cert_id).toBe(CERT_TRACKS.computerLiteracy.id);
    expect(plan.steps[1].title).toContain('게임스토리보드'); // 2학년 이후에 열리는 첫 핵심 과목
    expect(plan.steps[2].detail).toContain('기획서');
    expect(plan.ai_written).toBe(false);
    expect(plan.steps.every((s: PlanStep) => s.reason.length > 10)).toBe(true);
  });
  it('AICE 계열 자격을 권하는 진로에는 AICE Basic을, 그 밖에는 컴활을 추천한다', async () => {
    await profile('AI게임융합학과');
    await purpose({ career_id: 'ai-svc' });
    const { plan } = await make();
    expect(plan.steps[0].cert_id).toBe(CERT_TRACKS.aiceBasic.id);
    expect(plan.steps[0].title).toContain('AICE Basic');
    expect(certFor(['SQLD', 'ADsP']).id).toBe(CERT_TRACKS.computerLiteracy.id);
    expect(certFor(null).id).toBe(CERT_TRACKS.computerLiteracy.id);
  });
  it('직접 적은 진로는 자격증 → 채용 공고 읽기 → 스킬트리', async () => {
    await profile('간호학과');
    await purpose({ career_name: '응급실 간호사' });
    const { plan } = await make();
    expect(plan.steps.map((s: PlanStep) => s.kind)).toEqual(['cert', 'research', 'skilltree']);
    expect(plan.steps[1].title).toContain('응급실 간호사');
  });
  it('아직 모르는 학생은 진로 탐색이 첫 걸음이다', async () => {
    await profile('AI게임융합학과');
    await purpose({ undecided: true });
    const { plan } = await make();
    expect(plan.steps.map((s: PlanStep) => s.kind)).toEqual(['explore', 'cert', 'skilltree']);
  });
  it('문구에 "취업"을 쓰지 않는다', async () => {
    for (const body of [{ career_id: 'gplan' }, { career_name: '응급실 간호사' }, { undecided: true }]) {
      getMemoryStore().plans.clear();
      await profile('AI게임융합학과');
      await purpose(body);
      expect(JSON.stringify((await make()).plan.steps)).not.toContain('취업');
    }
  });
});

describe('AI 이유 문장', () => {
  it('AI가 쓴 이유를 걸음에 붙이고, 이름은 보내지 않는다', async () => {
    setReasonWriter(async (input, n) => { calls.push(input); return Array.from({ length: n }, (_, i) => `이유 ${i + 1}`); });
    await profile('AI게임융합학과');
    await purpose({ career_id: 'gplan', reason: '밸런스가 재미있어서' });
    const { plan } = await make();
    expect(plan.ai_written).toBe(true);
    expect(plan.steps.map((s: PlanStep) => s.reason)).toEqual(['이유 1', '이유 2', '이유 3']);
    const sent = JSON.stringify(calls[0]);
    expect(sent).toContain('게임 기획자의 역량 갖추기');
    expect(sent).toContain('AI게임융합학과');
    expect(sent).not.toContain('서연');
  });
  it('개수가 맞지 않거나 빈 답이면 기본 문장을 쓴다', () => {
    const steps: PlanStep[] = [{ kind: 'cert', title: 'a', detail: 'b', reason: '기본' }];
    expect(applyReasons(steps, ['x', 'y']).applied).toBe(false);
    expect(applyReasons(steps, ['  ']).steps[0].reason).toBe('기본');
    expect(applyReasons(steps, 'nope').applied).toBe(false);
    expect(applyReasons(steps, [' 새  이유 ']).steps[0].reason).toBe('새 이유');
  });
  it('근거가 그대로면 저장된 계획을 돌려주고 AI를 다시 부르지 않는다', async () => {
    await profile('AI게임융합학과');
    await purpose({ career_id: 'gplan' });
    const first = await make();
    const second = await make();
    expect(first.reused).toBe(false);
    expect(second.reused).toBe(true);
    expect(calls.length).toBe(1);
  });
  it('목적이 바뀌면 낡았다고 알리고 다시 만든다', async () => {
    await profile('AI게임융합학과');
    await purpose({ career_id: 'gplan' });
    await make();
    await purpose({ career_id: 'da' });
    expect((await (await planGET(req('/api/quest/plan'))).json()).stale).toBe(true);
    const again = await make();
    expect(again.reused).toBe(false);
    expect(again.plan.steps[2].detail).not.toContain('기획서');
    expect(calls.length).toBe(2);
  });
});
