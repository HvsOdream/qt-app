// 진로 목적: 학과별 선택지 → 목적 저장 → 다음 단계
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as meGET } from '@/app/api/quest/me/route';
import { PUT as profilePUT } from '@/app/api/quest/profile/route';
import { GET as careersGET } from '@/app/api/quest/careers/route';
import { PUT as purposePUT } from '@/app/api/quest/purpose/route';
import { getMemoryStore } from '../store';
import { careersOf } from '../careers';

const req = (path: string, method = 'GET', body?: unknown) =>
  new NextRequest(`http://test${path}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });
const profile = (department: string) =>
  profilePUT(req('/api/quest/profile', 'PUT', { name: '서연', department, grade: 1, career_clarity: 'exploring' }));
const save = (body: unknown) => purposePUT(req('/api/quest/purpose', 'PUT', body));

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv('QUEST_DEV_MODE', '1');
  const store = getMemoryStore();
  store.profiles.clear();
  store.purposes.clear();
});

describe('진로 선택지', () => {
  it('프로필이 없으면 먼저 프로필을 적게 한다', async () => {
    expect((await careersGET(req('/api/quest/careers'))).status).toBe(409);
    expect((await save({ undecided: true })).status).toBe(409);
  });
  it('AI게임융합학과는 선택지가 나오고, 띄어 써도 같은 학과로 본다', async () => {
    await profile('AI 게임융합학과');
    const data = await (await careersGET(req('/api/quest/careers'))).json();
    expect(data.careers.length).toBe(18);
    expect(data.careers.find((c: { id: string }) => c.id === 'gplan').short).toBe('게임 기획자');
  });
  it('자료가 없는 학과는 빈 목록이다', async () => {
    await profile('간호학과');
    expect((await (await careersGET(req('/api/quest/careers'))).json()).careers).toEqual([]);
  });
  it('선택지의 id는 겹치지 않는다', () => {
    const ids = careersOf('AI게임융합학과').map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('목적 저장', () => {
  it('프로필 다음 단계는 목적이고, 저장하면 홈이다', async () => {
    expect((await (await profile('AI게임융합학과')).json()).step).toBe('purpose');
    const res = await save({ career_id: 'gplan', reason: '  밸런스 잡는 게 재미있어서  ' });
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.purpose).toMatchObject({
      undecided: false, career_id: 'gplan', career_name: '게임 기획자',
      statement: '게임 기획자의 역량 갖추기', reason: '밸런스 잡는 게 재미있어서',
    });
    expect(body.step).toBe('home');
    const me = await (await meGET(req('/api/quest/me'))).json();
    expect(me.purpose.statement).toBe('게임 기획자의 역량 갖추기');
    expect(me.step).toBe('home');
  });
  it('고른 진로의 이름은 보낸 값이 아니라 자료의 이름을 쓴다', async () => {
    await profile('AI게임융합학과');
    const body = await (await save({ career_id: 'gplan', career_name: '아무거나' })).json();
    expect(body.purpose.career_name).toBe('게임 기획자');
  });
  it('직접 적은 진로와 직접 고친 목적 한 줄을 받는다', async () => {
    await profile('간호학과');
    const body = await (await save({ career_name: '응급실 간호사', statement: '응급 상황에 강한 간호사의 역량 갖추기' })).json();
    expect(body.purpose).toMatchObject({ career_id: null, career_name: '응급실 간호사', statement: '응급 상황에 강한 간호사의 역량 갖추기', reason: null });
  });
  it('"아직 모르겠어요"는 목적 없이 홈으로 넘어간다', async () => {
    await profile('AI게임융합학과');
    const body = await (await save({ undecided: true, career_id: 'gplan' })).json();
    expect(body.purpose).toMatchObject({ undecided: true, career_id: null, statement: null });
    expect(body.step).toBe('home');
  });
  it('목적을 바꾸면 덮어쓴다', async () => {
    await profile('AI게임융합학과');
    await save({ undecided: true });
    const body = await (await save({ career_id: 'da' })).json();
    expect(body.purpose).toMatchObject({ undecided: false, career_name: '데이터 분석가' });
    expect(getMemoryStore().purposes.size).toBe(1);
  });
  it('잘못된 값은 이유와 함께 거절한다', async () => {
    await profile('AI게임융합학과');
    const bad: [unknown, string][] = [
      [{}, '진로'],
      [{ career_id: 'nope' }, '찾을 수 없'],
      [{ career_name: '가'.repeat(31) }, '진로'],
      [{ career_id: 'gplan', statement: '가'.repeat(41) }, '목적'],
      [{ career_id: 'gplan', reason: '가'.repeat(201) }, '이유'],
    ];
    for (const [body, word] of bad) {
      const res = await save(body);
      expect(res.status).toBe(400);
      expect((await res.json()).error).toContain(word);
    }
    expect(getMemoryStore().purposes.size).toBe(0);
  });
});
