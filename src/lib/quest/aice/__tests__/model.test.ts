import { describe, expect, it } from 'vitest';
import { allDatasets } from '../datasets';
import { confusion, importance, regressionSample } from '../model';
import { isModelSkill, makeQuestion, SKILLS } from '../questions';
import { questionView } from '../view';

describe('모델·성능 평가 유형', () => {
  it('유형은 분석 10가지 뒤에 5가지가 이어진다', () => {
    expect(SKILLS.map((s) => isModelSkill(s.id))).toEqual([...Array(10).fill(false), ...Array(5).fill(true)]);
  });
  it('변수 중요도는 1위와 2위가 헷갈리지 않게 벌어져 있다', () => {
    for (const d of allDatasets()) {
      const imp = importance(d);
      expect(imp[0].score - imp[1].score, d.id).toBeGreaterThanOrEqual(0.03);
    }
  });
  it('혼동행렬의 합은 검증 건수이고, 기준 모형은 찍기보다 낫다', () => {
    for (const d of allDatasets().filter((x) => x.task === 'classification')) {
      const c = confusion(d);
      expect(c.tp + c.fp + c.fn + c.tn).toBe(c.n);
      expect((c.tp + c.tn) / c.n, d.id).toBeGreaterThan(0.5);
    }
  });
  it('회귀 표본은 5건이고 MAE가 표의 값과 맞는다', () => {
    for (const d of allDatasets().filter((x) => x.task === 'regression')) {
      const s = regressionSample(d);
      expect(s.pairs).toHaveLength(5);
      const mae = s.pairs.reduce((a, p) => a + Math.abs(p.actual - p.predicted), 0) / 5;
      expect(s.mae).toBeCloseTo(mae, 2);
    }
  });
  it('표를 읽는 문제에는 표가 있고, 데이터 도구는 끈다', () => {
    for (const d of allDatasets()) {
      for (const id of ['best', 'importance', 'evaluate', 'overfit']) {
        const v = questionView(makeQuestion(id, d.id)!);
        expect(v.table?.rows.length, `${id}.${d.id}`).toBeGreaterThan(1);
        expect(v.explore).toBe(false);
      }
      expect(questionView(makeQuestion('median', d.id)!).explore).toBe(true);
    }
  });
  it('데이터마다 답이 달라 외워서 풀 수 없다', () => {
    for (const id of ['split', 'best', 'overfit']) {
      expect(new Set(allDatasets().map((d) => makeQuestion(id, d.id)!.answer)).size, id).toBeGreaterThanOrEqual(3);
    }
  });
});
