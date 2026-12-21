// AICE 실습 API 흐름: 다음 문제 → 채점 → 정복. 메모리 저장소로 확인한다.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as next } from '@/app/api/quest/aice/next/route';
import { POST as answer } from '@/app/api/quest/aice/answer/route';
import { GET as dataset } from '@/app/api/quest/aice/dataset/[id]/route';
import { getMemoryStore } from '@/lib/quest/store';
import { questionById } from '../questions';

const req = (url: string, body?: unknown) =>
  new NextRequest(`http://localhost${url}`, body ? { method: 'POST', body: JSON.stringify(body) } : undefined);
const post = async (body: unknown) => (await answer(req('/api/quest/aice/answer', body))).json();
const state = async () => (await next(req('/api/quest/aice/next'))).json();

beforeEach(() => {
  vi.stubEnv('QUEST_DEV_MODE', '1');
  getMemoryStore().progress.clear();
});

describe('AICE 실습 API', () => {
  it('다음 문제에는 정답과 풀이가 없다', async () => {
    const s = await state();
    expect(s.skills).toHaveLength(15);
    expect(s.question.skill).toBe('task');
    expect(s.question).not.toHaveProperty('answer');
    expect(s.question).not.toHaveProperty('explain');
  });

  it('데이터에는 종속변수 표시가 없다', async () => {
    const res = await dataset(req('/api/quest/aice/dataset/gym'), { params: Promise.resolve({ id: 'gym' }) });
    const { dataset: d } = await res.json();
    expect(d.rows).toHaveLength(240);
    expect(d).not.toHaveProperty('target');
    expect(d).not.toHaveProperty('task');
    const missing = await dataset(req('/api/quest/aice/dataset/x'), { params: Promise.resolve({ id: 'x' }) });
    expect(missing.status).toBe(404);
  });

  it('서로 다른 데이터로 연속 3회 맞히면 정복하고 다음 유형으로 넘어간다', async () => {
    const seen: string[] = [];
    let s = await state();
    for (let i = 0; i < 3; i += 1) {
      seen.push(s.question.dataset);
      s = await post({ question_id: s.question.id, answer: questionById(s.question.id)!.answer });
      expect(s.correct).toBe(true);
      expect(s.just_mastered).toBe(i === 2);
    }
    expect(new Set(seen).size).toBe(3);
    expect(s.skills[0]).toMatchObject({ id: 'task', mastered: true });
    expect(s.question.skill).toBe('target');
  });

  it('틀리면 연속 기록이 처음으로 돌아가고 정답과 풀이를 알려 준다', async () => {
    let s = await state();
    s = await post({ question_id: s.question.id, answer: questionById(s.question.id)!.answer });
    expect(s.skills[0].streak).toBe(1);
    s = await post({ question_id: s.question.id, answer: '군집모형' });
    expect(s.correct).toBe(false);
    expect(s.answer).toBeTruthy();
    expect(s.explain).toBeTruthy();
    expect(s.skills[0].streak).toBe(0);
  });

  it('없는 문제와 빈 답은 거절한다', async () => {
    expect((await answer(req('/api/quest/aice/answer', { question_id: 'nope.gym', answer: '1' }))).status).toBe(400);
    expect((await answer(req('/api/quest/aice/answer', { question_id: 'task.gym', answer: ' ' }))).status).toBe(400);
  });
});
