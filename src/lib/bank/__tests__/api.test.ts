// API 경로를 메모리 저장소로 끝까지 돌려 본다: 가져오기 → 검수 → 현황 → 내보내기
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as listGET, PATCH as bulkPATCH, POST as importPOST } from '@/app/api/bank/route';
import { PATCH as itemPATCH } from '@/app/api/bank/[id]/route';
import { GET as statsGET } from '@/app/api/bank/stats/route';
import { GET as syncGET, POST as syncPOST } from '@/app/api/bank/sync/route';
import { GET as exportGET } from '@/app/api/bank/export/route';
import { getMemoryStore } from '../store';

const req = (path: string, method = 'GET', body?: unknown) =>
  new NextRequest(`http://test${path}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

// 서로 닮지 않은 문항을 만든다 (닮으면 중복 의심으로 걸린다)
const WORDS = ['정규화', '트랜잭션', '인덱스', '캡슐화', '스택', '회귀분석', '군집분석', '옵티마이저', '무결성', '다형성'];
const Q = (n: number, over: Record<string, unknown> = {}) => {
  const w = WORDS[n % WORDS.length];
  return {
    exam: '정보처리기사', node: '데이터베이스', year: 2024, round: 1, number: n,
    body: `${w}${n} ${String.fromCharCode(0xac00 + n * 37, 0xac00 + n * 91, 0xac00 + n * 143, 0xac00 + n * 211)} 문항`,
    choices: ['A', 'B', 'C', 'D'].map((c, i) => `${w}${c}${String.fromCharCode(0xb000 + n * 53 + i * 17, 0xb800 + n * 29 + i * 71)}`),
    answer: '②', explanation: '해설', ...over,
  };
};

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv('BANK_DEV_MODE', '1');
  const store = getMemoryStore();
  store.items = [];
  store.legacyRows = [];
});

describe('권한', () => {
  it('개발 모드가 아니면 로그인 없이 쓸 수 없다', async () => {
    vi.stubEnv('BANK_DEV_MODE', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://localhost:1');
    vi.stubEnv('SUPABASE_SERVICE_KEY', 'x');
    for (const res of [
      await listGET(req('/api/bank')),
      await importPOST(req('/api/bank', 'POST', { rows: [Q(1)] })),
      await statsGET(req('/api/bank/stats')),
      await exportGET(req('/api/bank/export')),
      await syncPOST(req('/api/bank/sync', 'POST', { picks: [] })),
      await itemPATCH(req('/api/bank/x', 'PATCH', { status: 'approved' }), ctx('x')),
    ]) {
      expect(res.status).toBe(401);
    }
    expect(getMemoryStore().items).toHaveLength(0);
  });
  it('운영 환경에서는 개발 모드 값이 있어도 무시한다', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://localhost:1');
    vi.stubEnv('SUPABASE_SERVICE_KEY', 'x');
    expect((await listGET(req('/api/bank'))).status).toBe(401);
  });
});

describe('가져오기', () => {
  it('미리 보기는 저장하지 않고, 실제 가져오기는 저장한다', async () => {
    const rows = [Q(1), Q(2), Q(2), { body: '' }, 'x'];
    const dry = await (await importPOST(req('/api/bank', 'POST', { rows, dryRun: true }))).json();
    expect(dry).toMatchObject({ dryRun: true, received: 5, inserted: 2, skippedInFile: 1, invalid: 2 });
    expect(getMemoryStore().items).toHaveLength(0);

    const real = await (await importPOST(req('/api/bank', 'POST', { rows }))).json();
    expect(real.inserted).toBe(2);
    expect(getMemoryStore().items).toHaveLength(2);
    expect(getMemoryStore().items[0]).toMatchObject({ answer: '2', status: 'pending', source: 'upload', created_by: 'dev' });

    // 같은 파일을 다시 올리면 하나도 늘지 않는다
    const again = await (await importPOST(req('/api/bank', 'POST', { rows }))).json();
    expect(again).toMatchObject({ inserted: 0, skippedExact: 3 });
    expect(getMemoryStore().items).toHaveLength(2);
  });
  it('빈 요청과 너무 큰 요청을 거절한다', async () => {
    expect((await importPOST(req('/api/bank', 'POST', { rows: [] }))).status).toBe(400);
    expect((await importPOST(req('/api/bank', 'POST', {}))).status).toBe(400);
    const big = Array.from({ length: 3001 }, (_, i) => ({ body: `q${i}` }));
    expect((await importPOST(req('/api/bank', 'POST', { rows: big }))).status).toBe(400);
  });
  it('정답 없는 문항은 확인 필요로 세고, 기본 시험명을 채운다', async () => {
    const r = await (await importPOST(req('/api/bank', 'POST', {
      rows: [Q(1, { exam: '', answer: '' })], defaults: { exam: 'ADsP', year: 2025 },
    }))).json();
    expect(r.needsCheck).toBe(1);
    expect(getMemoryStore().items[0]).toMatchObject({ exam: 'ADsP', year: 2024, answer: '' });
  });
});

describe('검수', () => {
  const seed = async () => {
    await importPOST(req('/api/bank', 'POST', {
      rows: [Q(1), Q(2), Q(3, { answer: '' }), Q(1, { body: Q(1).body + ' 2점', number: 9 })],
    }));
    return getMemoryStore().items;
  };

  it('검수 순서: 확인 필요 > 중복 의심 > 일반, 중복 원문을 함께 준다', async () => {
    const items = await seed();
    const res = await (await listGET(req('/api/bank?status=pending&order=review'))).json();
    expect(res.total).toBe(4);
    expect(res.items.map((i: { number: number }) => i.number)).toEqual([3, 9, 1, 2]);
    expect(res.items[1].duplicate_of).toBe(items[0].id);
    expect(res.originals.map((o: { id: string }) => o.id)).toEqual([items[0].id]);
  });
  it('정답이 없으면 승인을 막고, 정답을 채우면 승인된다', async () => {
    const items = await seed();
    const bad = items.find((i) => i.number === 3)!;
    const no = await itemPATCH(req(`/api/bank/${bad.id}`, 'PATCH', { status: 'approved' }), ctx(bad.id));
    expect(no.status).toBe(422);
    const ok = await itemPATCH(req(`/api/bank/${bad.id}`, 'PATCH', { answer: '④', status: 'approved' }), ctx(bad.id));
    expect(ok.status).toBe(200);
    expect((await ok.json()).item).toMatchObject({ answer: '4', status: 'approved', reviewed_by: 'dev' });
  });
  it('한꺼번에 승인할 때 문제 있는 문항은 남긴다', async () => {
    const items = await seed();
    const r = await (await bulkPATCH(req('/api/bank', 'PATCH', { ids: items.map((i) => i.id), status: 'approved' }))).json();
    expect(r).toEqual({ updated: 3, blocked: 1 });
    expect(items.filter((i) => i.status === 'approved')).toHaveLength(3);
    expect((await bulkPATCH(req('/api/bank', 'PATCH', { ids: [], status: 'approved' }))).status).toBe(400);
    expect((await bulkPATCH(req('/api/bank', 'PATCH', { ids: ['a'], status: 'nope' }))).status).toBe(400);
  });
  it('중복 의심 해제, 고치기, 되돌리기', async () => {
    const items = await seed();
    const dup = items.find((i) => i.number === 9)!;
    const r1 = await (await itemPATCH(req(`/api/bank/${dup.id}`, 'PATCH', { notDuplicate: true, node: '운영체제', difficulty: 9 }), ctx(dup.id))).json();
    expect(r1.item).toMatchObject({ duplicate_of: null, node: '운영체제', difficulty: 3 });
    await itemPATCH(req(`/api/bank/${dup.id}`, 'PATCH', { status: 'discarded' }), ctx(dup.id));
    const r2 = await (await itemPATCH(req(`/api/bank/${dup.id}`, 'PATCH', { status: 'pending' }), ctx(dup.id))).json();
    expect(r2.item).toMatchObject({ status: 'pending', reviewed_by: null, reviewed_at: null });
  });
  it('고친 결과가 다른 문항과 완전히 같아지면 거절한다', async () => {
    const items = await seed();
    const [a, b] = items;
    const res = await itemPATCH(req(`/api/bank/${b.id}`, 'PATCH', { body: a.body, choices: a.choices }), ctx(b.id));
    expect(res.status).toBe(409);
    const hashBefore = b.body_hash;
    await itemPATCH(req(`/api/bank/${b.id}`, 'PATCH', { body: '완전히 새로 쓴 본문입니다' }), ctx(b.id));
    expect(b.body_hash).not.toBe(hashBefore);
  });
  it('없는 문항·빈 요청·빈 본문을 거절한다', async () => {
    const items = await seed();
    expect((await itemPATCH(req('/api/bank/none', 'PATCH', { status: 'held' }), ctx('none'))).status).toBe(404);
    expect((await itemPATCH(req(`/api/bank/${items[0].id}`, 'PATCH', {}), ctx(items[0].id))).status).toBe(400);
    expect((await itemPATCH(req(`/api/bank/${items[0].id}`, 'PATCH', { body: '  ' }), ctx(items[0].id))).status).toBe(400);
  });
  it('필터와 검색', async () => {
    await seed();
    await importPOST(req('/api/bank', 'POST', { rows: [{ exam: 'ADsP', node: '통계', body: '표본분산의 정의는?', answer: '서술' }] }));
    expect((await (await listGET(req('/api/bank?exam=ADsP'))).json()).total).toBe(1);
    expect((await (await listGET(req(`/api/bank?q=${encodeURIComponent('표본분산')}`))).json()).total).toBe(1);
    expect((await (await listGET(req('/api/bank?dup=1'))).json()).total).toBe(1);
    expect((await (await listGET(req('/api/bank?limit=2&offset=4'))).json()).items).toHaveLength(1);
  });
});

describe('기존 데이터 가져오기', () => {
  beforeEach(() => {
    getMemoryStore().legacyRows = [
      { source: 'question_bank', origin_id: 'q1', subject: '정보처리기사', topic: 'DB', body: '정규화의 목적은?', choices: ['중복 제거', '속도 저하'], answer: '중복 제거', explanation: null, difficulty: 2 },
      { source: 'wn_scan', origin_id: 'w1', subject: '정보처리기사', topic: 'DB', body: '정규화의 목적은?', choices: ['속도 저하', '중복 제거'], answer: '중복 제거', explanation: null, difficulty: null },
      { source: 'wn_scan', origin_id: 'w2', subject: '게임기획', topic: '', body: 'MDA의 M은?', choices: [], answer: 'Mechanics', explanation: null, difficulty: null },
    ];
  });
  it('과목별 묶음을 보여 주고, 고른 과목만 가져오며, 두 번 가져오지 않는다', async () => {
    const g = await (await syncGET(req('/api/bank/sync'))).json();
    expect(g.groups).toHaveLength(3);
    expect((await syncPOST(req('/api/bank/sync', 'POST', { picks: [] }))).status).toBe(400);

    const picks = [
      { source: 'question_bank', subject: '정보처리기사', exam: '정보처리기사 필기' },
      { source: 'wn_scan', subject: '정보처리기사', exam: '정보처리기사 필기' },
      { source: 'hack', subject: 'x' },
    ];
    const r = await (await syncPOST(req('/api/bank/sync', 'POST', { picks }))).json();
    // 두 테이블에 같은 문항이 있어 하나만 들어간다
    expect(r).toMatchObject({ inserted: 1, skippedExact: 1, already: 0 });
    expect(getMemoryStore().items[0]).toMatchObject({ exam: '정보처리기사 필기', node: 'DB', answer: '1', source: 'question_bank', origin_id: 'q1' });

    const again = await (await syncPOST(req('/api/bank/sync', 'POST', { picks }))).json();
    expect(again.inserted).toBe(0);
    expect(getMemoryStore().items).toHaveLength(1);
    const g2 = await (await syncGET(req('/api/bank/sync'))).json();
    expect(g2.groups.find((x: { source: string }) => x.source === 'question_bank').imported).toBe(1);
  });
});

describe('현황과 내보내기', () => {
  it('승인 문항만 내보내고, 전체 범위에서도 폐기는 뺀다', async () => {
    await importPOST(req('/api/bank', 'POST', { rows: [Q(1), Q(2), Q(3), { exam: 'ADsP', node: '통계', body: '평균은?', answer: '합/개수' }] }));
    const items = getMemoryStore().items;
    await bulkPATCH(req('/api/bank', 'PATCH', { ids: [items[0].id, items[3].id], status: 'approved' }));
    await bulkPATCH(req('/api/bank', 'PATCH', { ids: [items[1].id], status: 'discarded' }));

    const stats = await (await statsGET(req('/api/bank/stats'))).json();
    expect(stats.counts).toEqual({ pending: 1, approved: 2, held: 0, discarded: 1 });
    expect(stats.exams.map((e: { exam: string }) => e.exam)).toEqual(['정보처리기사', 'ADsP']);

    const res = await exportGET(req('/api/bank/export'));
    expect(res.headers.get('content-disposition')).toContain('attachment');
    const exp = await res.json();
    expect(exp.questions).toHaveLength(2);
    expect(exp.questions.every((q: { reviewed: boolean }) => q.reviewed)).toBe(true);

    const one = await (await exportGET(req(`/api/bank/export?exam=${encodeURIComponent('정보처리기사')}`))).json();
    expect(one.questions).toHaveLength(1);
    expect(one.questions[0]).toMatchObject({ domain: '정보처리기사', answer: Q(1).choices[1], answer_index: 2 });

    const all = await exportGET(req('/api/bank/export?scope=all&format=csv'));
    expect(all.headers.get('content-type')).toContain('text/csv');
    expect(all.headers.get('x-question-count')).toBe('3');
    expect((await all.text()).trim().split('\r\n')).toHaveLength(4);
  });
  it('문항이 200개를 넘어도 빠짐없이 내보낸다', async () => {
    const rows = Array.from({ length: 450 }, (_, i) => ({ exam: 'ADsP', node: `과목${i % 3}`, body: `고유 문항 ${i} ${Math.sin(i).toString(36)} ${(i * 7919).toString(2)}`, answer: 'x' }));
    const r = await (await importPOST(req('/api/bank', 'POST', { rows }))).json();
    expect(r.inserted + r.skippedInFile).toBe(450);
    const exp = await (await exportGET(req('/api/bank/export?scope=all'))).json();
    expect(exp.questions).toHaveLength(r.inserted);
    expect(new Set(exp.questions.map((q: { id: string }) => q.id)).size).toBe(r.inserted);
  });
});
