// 학번 계정: 입력 검사, 참여 코드 확인, 가입 순서
import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { POST as joinPOST } from '@/app/api/quest/join/route';
import { POST as resetPOST } from '@/app/api/quest/teacher/reset-password/route';
import {
  joinWithCode, parseJoin, studentEmail, studentNoOf, tempPassword, type AccountDeps,
} from '../account';

function fake() {
  const log: string[] = [];
  const students = new Map<string, string>();
  const members: [string, string][] = [];
  const deps: AccountDeps = {
    async findTrack(code) { log.push('find'); return code === 'ABC234' ? { id: 't1', name: '컴활 2급' } : null; },
    async createStudent(no) {
      log.push('create');
      if (students.has(no)) return 'exists';
      students.set(no, `u-${no}`);
      return { userId: `u-${no}` };
    },
    async addMember(t, u) { log.push('member'); members.push([t, u]); },
  };
  return { deps, log, students, members };
}
const input = { code: 'ABC234', studentNo: '202712345', password: 'pw1234' };

describe('입력 검사', () => {
  it('코드는 대문자로, 학번은 빈칸과 줄표를 뺀다', () => {
    const r = parseJoin({ code: ' abc234 ', student_no: '2027-12 345', password: 'pw1234' });
    expect(r).toEqual({ ok: true, value: input });
  });
  it('빠지거나 잘못된 값은 이유와 함께 거절한다', () => {
    const bad: [Record<string, unknown>, string][] = [
      [{ student_no: '202712345', password: 'pw1234' }, '참여 코드'],
      [{ code: 'ABC234', password: 'pw1234' }, '학번'],
      [{ code: 'ABC234', student_no: '2027abc', password: 'pw1234' }, '숫자'],
      [{ code: 'ABC234', student_no: '123', password: 'pw1234' }, '숫자'],
      [{ code: 'ABC234', student_no: '202712345', password: '12345' }, '비밀번호'],
    ];
    for (const [body, word] of bad) {
      const r = parseJoin(body);
      expect(!r.ok && r.error).toContain(word);
    }
    expect(parseJoin(null).ok).toBe(false);
  });
  it('로그인 주소와 학번을 서로 바꿀 수 있고, 다른 주소는 학번 계정이 아니다', () => {
    expect(studentNoOf(studentEmail('202712345'))).toBe('202712345');
    expect(studentNoOf('s202712345@gmail.com')).toBeNull();
    expect(studentNoOf('prof@seoil.ac.kr')).toBeNull();
    expect(studentNoOf(null)).toBeNull();
  });
});

describe('가입', () => {
  it('코드가 맞으면 계정을 만들고 과정에 참여시킨다', async () => {
    const f = fake();
    expect(await joinWithCode(f.deps, input)).toEqual({ ok: true, track: { id: 't1', name: '컴활 2급' } });
    expect(f.log).toEqual(['find', 'create', 'member']);
    expect(f.members).toEqual([['t1', 'u-202712345']]);
  });
  it('코드가 틀리면 계정을 만들지 않는다', async () => {
    const f = fake();
    const r = await joinWithCode(f.deps, { ...input, code: 'ZZZZZZ' });
    expect(r).toMatchObject({ ok: false, status: 404 });
    expect(f.log).toEqual(['find']);
    expect(f.students.size).toBe(0);
  });
  it('이미 가입한 학번은 다시 만들지 않고 로그인을 안내한다', async () => {
    const f = fake();
    await joinWithCode(f.deps, input);
    const r = await joinWithCode(f.deps, { ...input, password: 'other-password' });
    expect(r).toMatchObject({ ok: false, status: 409 });
    expect(!r.ok && r.error).toContain('로그인');
    expect(f.members.length).toBe(1);
  });
});

describe('API', () => {
  const post = (path: string, body?: unknown) =>
    new NextRequest(`http://test${path}`, { method: 'POST', body: JSON.stringify(body ?? {}) });
  it('가입 API는 잘못된 입력을 DB에 닿기 전에 거절한다', async () => {
    const res = await joinPOST(post('/api/quest/join', { code: 'ABC234', student_no: 'x', password: 'pw1234' }));
    expect(res.status).toBe(400);
  });
  it('비밀번호 재설정은 로그인 없이 쓸 수 없다', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'http://localhost:1';
    process.env.SUPABASE_SERVICE_KEY ||= 'x';
    const res = await resetPOST(post('/api/quest/teacher/reset-password', { student_no: '202712345' }));
    expect(res.status).toBe(401);
  });
  it('임시 비밀번호는 8자이고 헷갈리는 글자가 없다', () => {
    let i = 0;
    const pw = tempPassword((max) => (i++ * 7) % max);
    expect(pw).toMatch(/^[a-hjkmnp-z2-9]{8}$/);
  });
});
