import { describe, expect, it } from 'vitest';
import { parseBankFile, parseDelimited, SAMPLE_CSV } from '../parse';
import { answerText, blockingIssues, issuesOf, itemKey, normalizeAnswer, similarity, sourceRef, stripChoiceMark, stripNumbering } from '../text';
import { hashOf, planImport, type Incoming } from '../merge';
import { computeStats } from '../stats';
import { buildExport, toCsv } from '../export';
import type { BankItem } from '../types';

const row = (over: Partial<Incoming> = {}): Incoming => ({
  exam: '정보처리기사', node: '데이터베이스', year: 2024, round: 1, number: 1,
  body: '관계형 데이터베이스에서 기본키의 특징으로 옳지 않은 것은?',
  choices: ['유일성을 가진다', 'NULL 값을 가질 수 없다', '중복 값을 허용한다', '튜플을 식별한다'],
  answer: '3', explanation: null, difficulty: null, source: 'upload', ...over,
});

const item = (over: Partial<BankItem> = {}): BankItem => ({
  id: 'a', exam: '정보처리기사', node: '데이터베이스', year: 2024, round: 1, number: 7,
  body: '문제', choices: ['가', '나', '다', '라'], answer: '2', explanation: '해설', difficulty: 3,
  source: 'upload', origin_id: null, body_hash: 'h', status: 'approved', duplicate_of: null,
  reviewed_by: null, reviewed_at: null, created_by: null, created_at: '2026-01-01', updated_at: '2026-01-01', ...over,
});

describe('글 정규화', () => {
  it('문제 번호와 보기 기호를 뗀다', () => {
    expect(stripNumbering('12. 다음 중 옳은 것은?')).toBe('다음 중 옳은 것은?');
    expect(stripNumbering('문제 3) 다음 중')).toBe('다음 중');
    expect(stripChoiceMark('① 스택')).toBe('스택');
    expect(stripChoiceMark('2) 큐')).toBe('큐');
    expect(stripChoiceMark('가. 트리')).toBe('트리');
  });
  it('숫자로 시작하는 본문·보기는 건드리지 않는다', () => {
    expect(stripNumbering('2024년 기준으로 옳은 것은?')).toBe('2024년 기준으로 옳은 것은?');
    expect(stripNumbering('3.5인치 디스크의 용량은?')).toBe('3.5인치 디스크의 용량은?');
    expect(stripChoiceMark('3.14')).toBe('3.14');
    expect(stripChoiceMark('80번 포트')).toBe('80번 포트');
    expect(stripChoiceMark('예) 사과')).toBe('예) 사과');
  });
  it('공백·문장부호·번호·보기 순서가 달라도 같은 문항으로 본다', () => {
    const a = itemKey('1. 다음 중  스택(Stack)의 특징은?', ['① LIFO', '② FIFO']);
    const b = itemKey('다음 중 스택 (stack) 의 특징은', ['FIFO', 'LIFO']);
    expect(a).toBe(b);
  });
  it('본문이 같아도 보기가 다르면 다른 문항이다', () => {
    expect(itemKey('옳지 않은 것은?', ['A1', 'B1'])).not.toBe(itemKey('옳지 않은 것은?', ['C1', 'D1']));
    expect(itemKey('포트 번호는?', ['80번 포트', '21번 포트'])).not.toBe(itemKey('포트 번호는?', ['443번 포트', '22번 포트']));
  });
  it('유사도는 같으면 1, 전혀 다르면 0에 가깝다', () => {
    expect(similarity('가나다라마', '가나다라마')).toBe(1);
    expect(similarity('가나다라마', '바사아자차')).toBe(0);
    expect(similarity('', '')).toBe(1);
  });
});

describe('정답 통일', () => {
  const choices = ['스택', '큐', '트리', '그래프'];
  it('여러 표기를 보기 번호로 바꾼다', () => {
    expect(normalizeAnswer('③', choices)).toBe('3');
    expect(normalizeAnswer('3번', choices)).toBe('3');
    expect(normalizeAnswer('(2)', choices)).toBe('2');
    expect(normalizeAnswer('b', choices)).toBe('2');
    expect(normalizeAnswer('트리', choices)).toBe('3');
    expect(normalizeAnswer('③ 트리', choices)).toBe('3');
  });
  it('범위를 벗어난 번호와 주관식 답은 그대로 둔다', () => {
    expect(normalizeAnswer('7', choices)).toBe('7');
    expect(normalizeAnswer('정규화', [])).toBe('정규화');
    expect(normalizeAnswer('42', [])).toBe('42');
    expect(normalizeAnswer('', choices)).toBe('');
  });
  it('정답 글과 문제점을 뽑는다', () => {
    expect(answerText({ answer: '2', choices })).toBe('큐');
    expect(answerText({ answer: '정규화', choices: [] })).toBe('정규화');
    expect(issuesOf({ body: '문제', choices, answer: '', node: '미분류', exam: '시험' })).toEqual(['정답 없음', '과목 미분류']);
    expect(blockingIssues({ body: '문제', choices, answer: '7', node: '과목', exam: '시험' })).toEqual(['정답이 보기와 맞지 않음']);
    expect(blockingIssues({ body: '문제', choices, answer: '1', node: '미분류', exam: '시험' })).toEqual([]);
  });
});

describe('파일 읽기', () => {
  it('견본 CSV를 읽는다', () => {
    const r = parseBankFile(SAMPLE_CSV);
    expect(r.format).toBe('csv');
    expect(r.errors).toEqual([]);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]).toMatchObject({
      exam: '정보처리기사', year: 2024, round: 1, number: 1, node: '소프트웨어 설계', answer: '3', difficulty: 2,
    });
    expect(r.rows[0].choices).toHaveLength(4);
  });
  it('따옴표 안의 쉼표·줄바꿈·따옴표와 BOM을 지킨다', () => {
    const t = parseDelimited('﻿문제,정답\r\n"가, ""나""\n다",1\r\n');
    expect(t).toEqual([['문제', '정답'], ['가, "나"\n다', '1']]);
  });
  it('탭 구분과 영문 제목, 한 칸에 적힌 보기를 읽는다', () => {
    const r = parseBankFile('question\tchoices\tanswer\n스택은?\t① LIFO ② FIFO ③ 둘 다 ④ 없음\t①\n큐는?\tLIFO|FIFO\tFIFO');
    expect(r.rows[0].choices).toEqual(['LIFO', 'FIFO', '둘 다', '없음']);
    expect(r.rows[0].answer).toBe('1');
    expect(r.rows[1].choices).toEqual(['LIFO', 'FIFO']);
    expect(r.rows[1].answer).toBe('2');
  });
  it('본문이 없는 줄은 줄 번호와 함께 알려 준다', () => {
    const r = parseBankFile('문제,정답\n,1\n있음,2');
    expect(r.rows).toHaveLength(1);
    expect(r.errors).toEqual([{ line: 2, message: '문제 본문이 없어 건너뜁니다' }]);
  });
  it('"문제" 열이 없으면 읽은 제목을 알려 준다', () => {
    const r = parseBankFile('제목,답\n가,1');
    expect(r.rows).toHaveLength(0);
    expect(r.errors[0].message).toContain('제목, 답');
  });
  it('JSON 배열과 questions 묶음을 읽는다', () => {
    const a = parseBankFile(JSON.stringify([{ 문제: 'Q1', 보기: ['a', 'b'], 정답: 'b', 연도: '2023년' }]));
    expect(a.rows[0]).toMatchObject({ body: 'Q1', answer: '2', year: 2023 });
    const b = parseBankFile(JSON.stringify({ questions: [{ question_text: 'Q2', choices: ['x', 'y'], correct_answer: 1 }] }));
    expect(b.rows[0]).toMatchObject({ body: 'Q2', answer: '1' });
    expect(parseBankFile('{"a":1}').errors[0].message).toContain('문항 목록');
    expect(parseBankFile('[{').errors[0].message).toContain('JSON');
    expect(parseBankFile('  ').errors[0].message).toContain('비어');
  });
});

describe('가져오기 계획', () => {
  it('완전히 같은 문항은 건너뛴다 (은행 안, 파일 안)', () => {
    const existing = [{ id: 'e1', exam: '정보처리기사', body: row().body, choices: row().choices, body_hash: hashOf(row().body, row().choices) }];
    const other = row({ body: '트랜잭션의 ACID 특성에 해당하지 않는 것은?', choices: ['원자성', '일관성', '확장성', '지속성'] });
    const plan = planImport([row({ body: `1. ${row().body}` }), other, other], existing);
    expect(plan.skippedExact).toBe(1);
    expect(plan.skippedInFile).toBe(1);
    expect(plan.toInsert).toHaveLength(1);
    expect(plan.toInsert[0].status).toBe('pending');
    expect(plan.toInsert[0].difficulty).toBe(3);
  });
  it('조금 다른 문항은 넣되 중복 의심으로 표시한다', () => {
    const base = row();
    const existing = [{ id: 'e1', exam: base.exam, body: base.body, choices: base.choices, body_hash: hashOf(base.body, base.choices) }];
    const near = row({ body: '관계형 데이터베이스에서 기본키의 특징으로 옳지 않은 것은 무엇인가?' });
    const plan = planImport([near], existing);
    expect(plan.flaggedDup).toBe(1);
    expect(plan.toInsert[0].duplicate_of).toBe('e1');
    expect(plan.toInsert[0].dupScore).toBeGreaterThanOrEqual(0.6);
  });
  it('같은 파일 안의 비슷한 문항도 앞 문항을 가리킨다', () => {
    const plan = planImport([row(), row({ body: row().body + ' (2점)' })], []);
    expect(plan.toInsert).toHaveLength(2);
    expect(plan.toInsert[1].duplicate_of).toBe(plan.toInsert[0].id);
  });
  it('표현만 바꾼 문항은 의심하고, 같은 과목의 다른 문항은 의심하지 않는다', () => {
    const base = row();
    const existing = [{ id: 'e1', exam: base.exam, body: base.body, choices: base.choices, body_hash: 'x' }];
    const reworded = row({
      body: '관계형 데이터베이스의 기본키(Primary Key) 특징으로 틀린 것은?',
      choices: ['유일성을 가진다.', 'NULL을 가질 수 없다.', '중복 값을 허용한다.', '튜플을 식별한다.'],
    });
    const different = row({
      body: '관계형 데이터베이스에서 외래키의 특징으로 옳지 않은 것은?',
      choices: ['참조 무결성을 보장한다', 'NULL 값을 가질 수 있다', '다른 릴레이션의 기본키를 참조한다', '항상 유일해야 한다'],
    });
    const plan = planImport([reworded, different], existing);
    expect(plan.toInsert.map((r) => r.duplicate_of)).toEqual(['e1', null]);
  });
  it('다른 시험의 비슷한 문항은 의심하지 않는다', () => {
    const base = row();
    const existing = [{ id: 'e1', exam: 'ADsP', body: base.body, choices: base.choices, body_hash: 'x' }];
    const plan = planImport([row({ body: base.body + ' 고르시오' })], existing);
    expect(plan.flaggedDup).toBe(0);
  });
  it('비어 있는 분류는 기본값, 그것도 없으면 미분류로 채운다', () => {
    const plan = planImport(
      [row({ exam: '', node: '', year: null, round: null }), row({ body: '다른 문제', exam: 'ADsP' })],
      [], { exam: '빅데이터분석기사', year: 2025, round: 2 }, 'u1',
    );
    expect(plan.toInsert[0]).toMatchObject({ exam: '빅데이터분석기사', node: '미분류', year: 2025, round: 2, created_by: 'u1' });
    expect(plan.toInsert[1].exam).toBe('ADsP');
    expect(plan.toInsert[1].year).toBe(2024);
  });
});

describe('현황 집계', () => {
  it('시험·과목별로 세고 목표 대비 부족분을 낸다', () => {
    const mk = (exam: string, node: string, status: BankItem['status'], dup = false) =>
      ({ exam, node, status, duplicate_of: dup ? 'x' : null, source: 'upload' as const });
    const items = [
      ...Array.from({ length: 30 }, () => mk('정처기', 'DB', 'approved')),
      ...Array.from({ length: 5 }, () => mk('정처기', '설계', 'approved')),
      mk('정처기', '설계', 'pending', true),
      mk('정처기', '설계', 'discarded'),
      mk('ADsP', '통계', 'held'),
    ];
    const s = computeStats(items);
    expect(s.total).toBe(38);
    expect(s.counts).toEqual({ pending: 1, approved: 35, held: 1, discarded: 1 });
    expect(s.dupSuspect).toBe(1);
    expect(s.exams[0].exam).toBe('정처기');
    expect(s.exams[0].progress).toBe(12);
    expect(s.exams[0].nodesReady).toBe(1);
    const design = s.exams[0].nodes.find((n) => n.node === '설계')!;
    expect(design).toMatchObject({ total: 6, approved: 5, pending: 1, shortfall: 25 });
    expect(computeStats([]).exams).toEqual([]);
  });
});

describe('내보내기', () => {
  it('QuestAI 스키마로 바꾼다', () => {
    const exp = buildExport(
      [item({ id: 'b', node: '설계', number: 2 }), item({ id: 'a' }), item({ id: 'c', source: 'wn_generated', answer: '서술형 답', choices: [] })],
      new Date('2026-12-16T00:00:00Z'),
    );
    expect(exp.nodes).toEqual([
      { domain: '정보처리기사', order_no: 1, title: '데이터베이스', question_count: 2 },
      { domain: '정보처리기사', order_no: 2, title: '설계', question_count: 1 },
    ]);
    const a = exp.questions.find((q) => q.id === 'a')!;
    expect(a).toMatchObject({ answer: '나', answer_index: 2, source: 'manual', reviewed: true, source_ref: '정보처리기사 2024년 1회 7번' });
    const c = exp.questions.find((q) => q.id === 'c')!;
    expect(c).toMatchObject({ answer: '서술형 답', answer_index: null, source: 'ai_similar' });
    expect(sourceRef({ exam: 'ADsP', year: null, round: null, number: null })).toBe('ADsP');
  });
  it('CSV는 쉼표·따옴표를 감싸고 수식으로 읽히는 칸을 막는다', () => {
    const csv = toCsv(buildExport([item({ body: '=SUM(A1), "따옴표"', explanation: '줄\n바꿈' })]));
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain('"\'=SUM(A1), ""따옴표"""');
    expect(csv).toContain('"줄\n바꿈"');
    expect(csv.split('\r\n')[0]).toContain('choice1,choice2,choice3,choice4,answer');
  });
});
