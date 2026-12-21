// AICE Basic 모델 학습·성능 평가(시험 11~15번) 연습.
// 실제 시험은 AI 도구가 모델을 만들고, 응시자는 결과를 읽고 고른다.
// 여기서는 도구 없이 "결과 표를 읽고 해석하기"를 연습한다.
// 변수 중요도·혼동행렬·오차는 실습 데이터로 간단한 기준 모형을 실제로 계산해 만든다.
// 모델 비교표와 과적합 표의 점수는 연습용 예시 값이다.
import type { Dataset } from './datasets';
import { allDatasets } from './datasets';
import { mean, median, numbers, pearson, round2, valueCounts, type Row } from './stats';

export interface ResultTable { caption: string; headers: string[]; rows: (string | number)[][] }
export interface Built { text: string; choices: string[]; answer: string; explain: string; table?: ResultTable }

const SPLITS: [number, number][] = [[8, 2], [7, 3], [75, 25], [9, 1]];
const order = (d: Dataset) => Math.max(0, allDatasets().findIndex((x) => x.id === d.id));
const features = (d: Dataset) => d.columns.filter((c) => c.type === 'number' && c.name !== d.target);
const labelOf = (d: Dataset, name: string) => d.columns.find((c) => c.name === name)?.label ?? name;

// 종속변수를 숫자로 본 데이터. 분류는 가장 많은 값 = 0, 나머지 = 1.
function withY(d: Dataset): { rows: Row[]; positive: string; negative: string } {
  if (d.task === 'regression') return { rows: d.rows.map((r) => ({ ...r, __y: r[d.target] })), positive: '', negative: '' };
  const [neg, pos] = valueCounts(d.rows, d.target).map((v) => v.value);
  return { rows: d.rows.map((r) => ({ ...r, __y: String(r[d.target]) === pos ? 1 : 0 })), positive: pos, negative: neg };
}

// 변수 중요도: 종속변수와의 상관 크기를 합이 1이 되게 나눈 값
export function importance(d: Dataset): { name: string; score: number; r: number }[] {
  const { rows } = withY(d);
  const raw = features(d).map((c) => ({ name: c.name, r: pearson(rows, c.name, '__y') ?? 0 }));
  const total = raw.reduce((a, b) => a + Math.abs(b.r), 0) || 1;
  return raw.map((x) => ({ ...x, score: round2(Math.abs(x.r) / total) })).sort((a, b) => b.score - a.score);
}

const validCount = (d: Dataset) => { const [a, b] = SPLITS[order(d) % SPLITS.length]; return Math.round((d.rows.length * b) / (a + b)); };

// 기준 모형(분류): 가장 중요한 변수 하나가 학습 데이터의 중앙값 이상이면 한쪽으로 예측한다
export function confusion(d: Dataset) {
  const { rows, positive, negative } = withY(d);
  const top = importance(d)[0];
  const n = validCount(d);
  const train = rows.slice(0, rows.length - n);
  const valid = rows.slice(rows.length - n);
  const cut = median(numbers(train, top.name))!;
  let tp = 0, fp = 0, fn = 0, tn = 0;
  for (const r of valid) {
    const high = (r[top.name] as number) >= cut;
    const pred = (top.r >= 0 ? high : !high) ? 1 : 0;
    if (pred === 1 && r.__y === 1) tp += 1;
    else if (pred === 1) fp += 1;
    else if (r.__y === 1) fn += 1;
    else tn += 1;
  }
  return { tp, fp, fn, tn, n, positive, negative, feature: top.name };
}

// 기준 모형(회귀): 가장 중요한 변수 하나로 만든 직선. 검증 데이터 앞의 5건을 보여 준다
export function regressionSample(d: Dataset) {
  const { rows } = withY(d);
  const top = importance(d)[0];
  const n = validCount(d);
  const train = rows.slice(0, rows.length - n);
  const xs = numbers(train, top.name);
  const ys = numbers(train, '__y');
  const mx = mean(xs)!;
  const my = mean(ys)!;
  let sxy = 0, sxx = 0;
  train.forEach((r) => { const x = r[top.name] as number; sxy += (x - mx) * ((r.__y as number) - my); sxx += (x - mx) ** 2; });
  const slope = sxx ? sxy / sxx : 0;
  const pairs = rows.slice(rows.length - n, rows.length - n + 5)
    .map((r) => ({ actual: r.__y as number, predicted: Math.round(my + slope * ((r[top.name] as number) - mx)) }));
  const mae = round2(mean(pairs.map((p) => Math.abs(p.actual - p.predicted)))!);
  return { pairs, mae, feature: top.name };
}

const CLS_MODELS = ['로지스틱 회귀', '의사결정나무', '랜덤 포레스트', '그래디언트 부스팅'];
const REG_MODELS = ['선형 회귀', '의사결정나무', '랜덤 포레스트', '그래디언트 부스팅'];
const rotate = <T,>(items: T[], k: number) => items.map((_, i) => items[(i + k) % items.length]);

export const MODEL_BUILDERS: Record<string, (d: Dataset) => Built> = {
  split: (d) => {
    const [a, b] = SPLITS[order(d) % SPLITS.length];
    const n = validCount(d);
    return {
      text: `전체 ${d.rows.length}행을 학습용 ${a} : 검증용 ${b} 비율로 나눕니다. 검증용 데이터는 몇 행인지 쓰세요.`,
      choices: [], answer: String(n),
      explain: `${d.rows.length} × ${b} / ${a + b} = ${n}행입니다. 검증용 데이터는 모델이 학습 때 보지 못한 데이터로 실력을 확인하는 데 씁니다.`,
    };
  },
  best: (d) => {
    const cls = d.task === 'classification';
    const names = cls ? CLS_MODELS : REG_MODELS;
    const scores = rotate(cls ? [0.78, 0.84, 0.81, 0.74] : [14.2, 9.6, 11.8, 16.5], order(d));
    const best = cls ? Math.max(...scores) : Math.min(...scores);
    const answer = names[scores.indexOf(best)];
    return {
      text: cls
        ? 'AI 도구가 모델 네 개를 학습한 결과입니다. 검증 정확도를 기준으로 가장 좋은 모델을 고르세요.'
        : 'AI 도구가 모델 네 개를 학습한 결과입니다. 검증 RMSE를 기준으로 가장 좋은 모델을 고르세요.',
      choices: names, answer,
      table: { caption: '모델 비교 (연습용 예시 값)', headers: ['모델', cls ? '검증 정확도' : '검증 RMSE'], rows: names.map((m, i) => [m, scores[i]]) },
      explain: cls
        ? `정확도는 클수록 좋습니다. 가장 큰 값은 ${best}이고, ${answer} 모델입니다.`
        : `RMSE는 예측이 실제와 벗어난 정도라서 작을수록 좋습니다. 가장 작은 값은 ${best}이고, ${answer} 모델입니다.`,
    };
  },
  importance: (d) => {
    const imp = importance(d);
    return {
      text: '변수 중요도 표입니다. 예측에 가장 큰 영향을 주는 변수를 고르세요.',
      choices: features(d).map((c) => c.name), answer: imp[0].name,
      table: { caption: '변수 중요도', headers: ['변수', '중요도'], rows: features(d).map((c) => [`${c.label} (${c.name})`, imp.find((x) => x.name === c.name)!.score]) },
      explain: `${labelOf(d, imp[0].name)} 열의 중요도가 ${imp[0].score}(으)로 가장 큽니다. 중요도가 큰 변수일수록 예측값을 크게 움직입니다.`,
    };
  },
  evaluate: (d) => {
    if (d.task === 'classification') {
      const c = confusion(d);
      const acc = round2((c.tp + c.tn) / c.n);
      return {
        text: '검증 데이터의 혼동행렬입니다. 정확도를 소수 둘째 자리까지 쓰세요. (예: 0.75)',
        choices: [], answer: String(acc),
        table: {
          caption: `혼동행렬 (검증 ${c.n}건)`, headers: ['', `예측: ${c.positive}`, `예측: ${c.negative}`],
          rows: [[`실제: ${c.positive}`, c.tp, c.fn], [`실제: ${c.negative}`, c.fp, c.tn]],
        },
        explain: `맞게 예측한 건수는 ${c.tp} + ${c.tn} = ${c.tp + c.tn}건입니다. ${c.tp + c.tn} / ${c.n} = ${acc}입니다.`,
      };
    }
    const s = regressionSample(d);
    return {
      text: '검증 데이터 5건의 실제값과 예측값입니다. 평균 절대 오차(MAE)를 쓰세요.',
      choices: [], answer: String(s.mae),
      table: { caption: '실제값과 예측값', headers: ['번호', '실제값', '예측값'], rows: s.pairs.map((p, i) => [i + 1, p.actual, p.predicted]) },
      explain: `차이의 크기는 ${s.pairs.map((p) => Math.abs(p.actual - p.predicted)).join(', ')}이고, 이 다섯 값의 평균은 ${s.mae}입니다.`,
    };
  },
  overfit: (d) => {
    const names = d.task === 'classification' ? CLS_MODELS : REG_MODELS;
    // 과적합은 나무 계열 모델에서 주로 생기므로 그중 하나에 둔다. 데이터마다 자리가 다르다
    const at = [1, 2, 3, 1][order(d) % 4];
    const others = rotate([[0.86, 0.84], [0.9, 0.87], [0.83, 0.8]], order(d));
    const pairs = names.map((_, i) => (i === at ? [0.99, 0.71] : others[i < at ? i : i - 1]));
    const train = pairs.map((x) => x[0]);
    const valid = pairs.map((x) => x[1]);
    const gaps = train.map((t, i) => round2(t - valid[i]));
    const worst = gaps.indexOf(Math.max(...gaps));
    const metric = d.task === 'classification' ? '정확도' : '결정계수(R²)';
    return {
      text: `모델별 학습 점수와 검증 점수(${metric})입니다. 과적합이 가장 심한 모델을 고르세요.`,
      choices: names, answer: names[worst],
      table: { caption: '학습 점수와 검증 점수 (연습용 예시 값)', headers: ['모델', '학습', '검증'], rows: names.map((m, i) => [m, train[i], valid[i]]) },
      explain: `${names[worst]} 모델은 학습 점수 ${train[worst]}, 검증 점수 ${valid[worst]}, 차이 ${gaps[worst]}(으)로 가장 크게 벌어집니다. 학습 데이터만 외워서 처음 보는 데이터에 약한 상태가 과적합입니다.`,
    };
  },
};
