// 로그인 뒤 첫 단계: 내 정보 조회 → 프로필 저장 → 다음 단계
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as meGET } from '@/app/api/quest/me/route';
import { PUT as profilePUT } from '@/app/api/quest/profile/route';
import { getMemoryStore } from '../store';
import { parseProfile } from '../types';

const req = (path: string, method = 'GET', body?: unknown) =>
  new NextRequest(`http://test${path}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });

const GOOD = { name: '서연', department: 'AI게임융합학과', grade: 1, career_clarity: 'exploring' };

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv('QUEST_DEV_MODE', '1');
  getMemoryStore().profiles.clear();
  getMemoryStore().purposes.clear();
});

describe('권한', () => {
  it('개발 모드가 아니면 로그인 없이 쓸 수 없다', async () => {
    vi.stubEnv('QUEST_DEV_MODE', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://localhost:1');
    vi.stubEnv('SUPABASE_SERVICE_KEY', 'x');
    expect((await meGET(req('/api/quest/me'))).status).toBe(401);
    expect((await profilePUT(req('/api/quest/profile', 'PUT', GOOD))).status).toBe(401);
  });

  it('운영 빌드에서는 개발 모드가 꺼진다', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://localhost:1');
    vi.stubEnv('SUPABASE_SERVICE_KEY', 'x');
    expect((await meGET(req('/api/quest/me'))).status).toBe(401);
  });
});

describe('프로필', () => {
  it('처음에는 프로필이 없고 프로필 단계로 보낸다', async () => {
    const data = await (await meGET(req('/api/quest/me'))).json();
    expect(data.profile).toBeNull();
    expect(data.step).toBe('profile');
    expect(data.role).toBe('student');
  });

  it('저장하면 목적 단계로 넘어가고 다시 조회해도 남아 있다', async () => {
    const saved = await profilePUT(req('/api/quest/profile', 'PUT', { ...GOOD, name: '  서연  ', grade: '1' }));
    expect(saved.status).toBe(200);
    const body = await saved.json();
    expect(body.profile).toMatchObject({ ...GOOD, user_id: 'dev' });
    expect(body.step).toBe('purpose');
    const me = await (await meGET(req('/api/quest/me'))).json();
    expect(me.profile.department).toBe('AI게임융합학과');
    expect(me.step).toBe('purpose');
  });

  it('다시 저장하면 고쳐지고 처음 만든 때는 그대로다', async () => {
    const first = await (await profilePUT(req('/api/quest/profile', 'PUT', GOOD))).json();
    const second = await (await profilePUT(req('/api/quest/profile', 'PUT', { ...GOOD, grade: 2 }))).json();
    expect(second.profile.grade).toBe(2);
    expect(second.profile.created_at).toBe(first.profile.created_at);
    expect(getMemoryStore().profiles.size).toBe(1);
  });

  it('빠지거나 잘못된 값은 이유와 함께 거절한다', async () => {
    const bad: [Record<string, unknown>, string][] = [
      [{ ...GOOD, name: ' ' }, '이름'],
      [{ ...GOOD, name: '가'.repeat(21) }, '이름'],
      [{ ...GOOD, department: '' }, '학과'],
      [{ ...GOOD, grade: 5 }, '학년'],
      [{ ...GOOD, grade: 1.5 }, '학년'],
      [{ ...GOOD, career_clarity: 'x' }, '진로'],
    ];
    for (const [body, word] of bad) {
      const res = await profilePUT(req('/api/quest/profile', 'PUT', body));
      expect(res.status).toBe(400);
      expect((await res.json()).error).toContain(word);
    }
    expect((await profilePUT(req('/api/quest/profile', 'PUT'))).status).toBe(400);
    expect(getMemoryStore().profiles.size).toBe(0);
  });

  it('입력에 섞인 다른 값은 저장하지 않는다', () => {
    const r = parseProfile({ ...GOOD, user_id: 'other', role: 'teacher' });
    expect(r.ok && Object.keys(r.value).sort()).toEqual(['career_clarity', 'department', 'grade', 'name']);
  });
});
