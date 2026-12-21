import { describe, expect, it } from 'vitest';
import { allDatasets } from '../datasets';
import { applyAnswer, emptyProgress, isCorrect, makeQuestion, MASTERY_STREAK, nextQuestion, SKILLS, type SkillProgress } from '../questions';
import { countWhere, fillWithMode, median, missingCount, pearson, valueCounts } from '../stats';

describe('계산', () => {
  const rows = [
    { a: 1, b: 2, c: 'x' }, { a: 2, b: 4, c: 'x' }, { a: 3, b: 6, c: null }, { a: 4, b: 8, c: 'y' },
  ];
  it('중앙값·결측치·건수·상관', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBeNull();
    expect(missingCount(rows, 'c')).toBe(1);
    expect(valueCounts(rows, 'c')).toEqual([{ value: 'x', count: 2 }, { value: 'y', count: 1 }]);
    expect(countWhere(rows, [{ column: 'c', value: 'x' }])).toBe(2);
    expect(pearson(rows, 'a', 'b')).toBeCloseTo(1);
  });
  it('최빈값으로 채우면 결측치가 없어지고 원본은 그대로다', () => {
    const filled = fillWithMode(rows, 'c');
    expect(missingCount(filled, 'c')).toBe(0);
    expect(valueCounts(filled, 'c')[0]).toEqual({ value: 'x', count: 3 });
    expect(missingCount(rows, 'c')).toBe(1);
  });
});

describe('데이터와 문제', () => {
  it('데이터는 분류와 회귀가 모두 있고, 결측치가 있는 열이 있다', () => {
    const ds = allDatasets();
    expect(ds.length).toBeGreaterThanOrEqual(MASTERY_STREAK + 1);
    expect(new Set(ds.map((d) => d.task))).toEqual(new Set(['classification', 'regression']));
    for (const d of ds) {
      expect(d.rows.length).toBe(240);
      expect(d.columns.some((c) => missingCount(d.rows, c.name) > 0)).toBe(true);
      expect(d.columns.map((c) => c.name)).toContain(d.target);
    }
  });
  it('모든 유형 × 모든 데이터에서 문제가 만들어지고 정답이 보기에 있다', () => {
    for (const s of SKILLS) for (const d of allDatasets()) {
      const q = makeQuestion(s.id, d.id)!;
      expect(q, `${s.id}.${d.id}`).toBeTruthy();
      expect(q.answer).not.toBe('');
      expect(q.answer).not.toContain('NaN');
      if (q.choices.length) {
        expect(q.choices, q.id).toContain(q.answer);
        expect(new Set(q.choices).size, q.id).toBe(q.choices.length);
      }
      expect(isCorrect(q, q.answer)).toBe(true);
    }
    expect(makeQuestion('nope', 'gym')).toBeNull();
    expect(makeQuestion('task', 'nope')).toBeNull();
  });
  it('상관 문제는 1등과 2등의 차이가 뚜렷하다 (답이 애매하지 않게)', () => {
    for (const d of allDatasets()) {
      const nums = d.columns.filter((c) => c.type === 'number' && c.name !== d.target);
      const rs = nums.slice(1).map((c) => pearson(d.rows, nums[0].name, c.name)!).sort((a, b) => b - a);
      expect(rs[0] - rs[1], d.id).toBeGreaterThan(0.1);
    }
  });
  it('채점: 숫자는 쉼표와 빈칸을 너그럽게, 틀린 값과 빈 값은 오답', () => {
    const q = makeQuestion('median', 'cafe')!;
    expect(isCorrect(q, ` ${q.answer} `)).toBe(true);
    expect(isCorrect(q, Number(q.answer))).toBe(true);
    expect(isCorrect(q, String(Number(q.answer) + 1))).toBe(false);
    expect(isCorrect(q, '')).toBe(false);
    expect(isCorrect(q, 'abc')).toBe(false);
    expect(isCorrect(makeQuestion('task', 'gym')!, '회귀모형')).toBe(false);
  });
});

describe('정복 규칙', () => {
  const now = '2027-02-01T00:00:00Z';
  it('서로 다른 데이터로 연속 3회 맞히면 정복', () => {
    let p = emptyProgress();
    p = applyAnswer(p, 'gym', true, now);
    p = applyAnswer(p, 'cafe', true, now);
    expect(p.mastered_at).toBeNull();
    p = applyAnswer(p, 'library', true, now);
    expect(p.mastered_at).toBe(now);
    expect(p).toMatchObject({ attempts: 3, correct: 3 });
  });
  it('같은 데이터를 다시 맞혀도 횟수가 늘지 않는다', () => {
    let p = emptyProgress();
    for (let i = 0; i < 5; i += 1) p = applyAnswer(p, 'gym', true, now);
    expect(p.streak).toEqual(['gym']);
    expect(p.mastered_at).toBeNull();
  });
  it('틀리면 연속 기록이 처음으로 돌아가지만, 이미 정복한 것은 유지된다', () => {
    let p = applyAnswer(applyAnswer(emptyProgress(), 'gym', true, now), 'cafe', true, now);
    p = applyAnswer(p, 'library', false, now);
    expect(p.streak).toEqual([]);
    let done: SkillProgress = { streak: ['gym', 'cafe', 'library'], mastered_at: now, attempts: 3, correct: 3 };
    done = applyAnswer(done, 'delivery', false, '2027-02-02T00:00:00Z');
    expect(done.mastered_at).toBe(now);
  });
  it('다음 문제는 정복하지 못한 첫 유형을, 아직 안 쓴 데이터로 낸다', () => {
    expect(nextQuestion({})!.skill).toBe('task');
    const progress = { task: { streak: [], mastered_at: now, attempts: 3, correct: 3 }, target: { streak: ['gym', 'cafe'], mastered_at: null, attempts: 2, correct: 2 } };
    const q = nextQuestion(progress)!;
    expect(q.skill).toBe('target');
    expect(['library', 'delivery']).toContain(q.dataset);
    const all = Object.fromEntries(SKILLS.map((s) => [s.id, { streak: [], mastered_at: now, attempts: 3, correct: 3 }]));
    expect(nextQuestion(all)).toBeNull();
  });
});
