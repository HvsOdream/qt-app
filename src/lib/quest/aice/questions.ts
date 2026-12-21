// AICE Basic 분석·전처리 실습의 문제 유형 10가지.
// 문제와 정답은 데이터에서 계산해 만든다. 같은 유형을 데이터만 바꿔 여러 번 낼 수 있다.
import type { Dataset } from './datasets';
import { allDatasets, datasetById } from './datasets';
import { MODEL_BUILDERS, type ResultTable } from './model';
import {
  countWhere, fillWithMode, median, missingCount, mode, numbers, pearson, round2, valueCounts, type Row,
} from './stats';

export interface Skill {
  id: string;
  area: '과제 이해' | '탐색적 분석' | '전처리' | '모델링' | '성능 평가';
  name: string;
  tip: string; // 도구에서 어디를 보면 되는지
}

export const SKILLS: Skill[] = [
  { id: 'task', area: '과제 이해', name: '알맞은 모형 고르기', tip: '예측하려는 값이 범주(예/아니오)인지 숫자인지 봅니다.' },
  { id: 'target', area: '과제 이해', name: '종속변수 찾기', tip: '과제가 예측하려는 값이 들어 있는 열입니다.' },
  { id: 'missing', area: '탐색적 분석', name: '결측치 개수 세기', tip: '열 요약에서 "결측치"를 봅니다.' },
  { id: 'median', area: '탐색적 분석', name: '중앙값 구하기', tip: '열 요약에서 "중앙값"을 봅니다.' },
  { id: 'corr', area: '탐색적 분석', name: '상관관계가 큰 변수 찾기', tip: '상관관계 표에서 기준 열의 줄을 봅니다.' },
  { id: 'count1', area: '탐색적 분석', name: '조건에 맞는 건수 세기', tip: '조건을 하나 걸고 남은 행 수를 봅니다.' },
  { id: 'group', area: '탐색적 분석', name: '그룹별 중앙값 비교', tip: '조건으로 그룹을 고른 뒤 열 요약의 중앙값을 봅니다.' },
  { id: 'top', area: '탐색적 분석', name: '가장 많은 범주 찾기', tip: '열 요약의 값별 건수에서 맨 위를 봅니다.' },
  { id: 'count2', area: '탐색적 분석', name: '두 조건에 맞는 건수 세기', tip: '조건을 두 개 걸고 남은 행 수를 봅니다.' },
  { id: 'fill', area: '전처리', name: '결측치를 최빈값으로 채우기', tip: '"결측치를 최빈값으로 채우기"를 누른 뒤 값별 건수를 봅니다.' },
  // 여기부터는 시험 11~15번. 도구가 낸 결과 표를 읽고 해석한다.
  { id: 'split', area: '모델링', name: '학습·검증 데이터 나누기', tip: '전체 행 수에 검증용 비율을 곱합니다.' },
  { id: 'best', area: '모델링', name: '가장 좋은 모델 고르기', tip: '정확도는 클수록, 오차(RMSE)는 작을수록 좋습니다.' },
  { id: 'importance', area: '성능 평가', name: '변수 중요도 읽기', tip: '중요도 값이 가장 큰 변수를 찾습니다.' },
  { id: 'evaluate', area: '성능 평가', name: '성능 지표 계산하기', tip: '정확도 = 맞게 예측한 건수 / 전체 건수, MAE = 실제값과 예측값 차이 크기의 평균입니다.' },
  { id: 'overfit', area: '성능 평가', name: '과적합 알아보기', tip: '학습 점수는 높은데 검증 점수가 크게 떨어지는 모델을 찾습니다.' },
];
// 결과 표를 읽는 유형. 데이터 살펴보기 도구 없이 푼다.
export const isModelSkill = (id: string) => id in MODEL_BUILDERS;
export const skillById = (id: string) => SKILLS.find((s) => s.id === id) ?? null;
export const MASTERY_STREAK = 3;

export interface Question {
  id: string;          // `${skill}.${dataset}`
  skill: string;
  dataset: string;
  text: string;
  choices: string[];   // 비어 있으면 값을 직접 적는 문제
  answer: string;
  explain: string;
  table?: ResultTable;  // 도구가 낸 결과 표 (모델·성능 평가 유형)
}

// 조사(이/가, 과/와)가 어색해지지 않게 늘 "… 열"로 끝낸다
const label = (d: Dataset, name: string) => `${d.columns.find((c) => c.name === name)?.label ?? name}(${name}) 열`;
const numCols = (d: Dataset) => d.columns.filter((c) => c.type === 'number' && c.name !== d.target);
const catCols = (d: Dataset) => d.columns.filter((c) => c.type === 'category' && c.name !== d.target);
const withMissing = (d: Dataset) => d.columns.find((c) => missingCount(d.rows, c.name) > 0)!;
const groupRows = (d: Dataset): { col: string; value: string; rows: Row[] } => {
  const col = d.task === 'classification' ? d.target : catCols(d)[catCols(d).length - 1].name;
  const value = valueCounts(d.rows, col)[0].value;
  return { col, value, rows: d.rows.filter((r) => String(r[col]) === value) };
};

const BUILDERS: Record<string, (d: Dataset) => Omit<Question, 'id' | 'skill' | 'dataset'>> = {
  task: (d) => ({
    text: '이 과제에 알맞은 머신러닝 모형을 고르세요.',
    choices: ['회귀모형', '분류모형', '군집모형', '시계열모형'],
    answer: d.task === 'classification' ? '분류모형' : '회귀모형',
    explain: d.task === 'classification'
      ? `예측하려는 ${label(d, d.target)}의 값이 범주라서 분류모형입니다.`
      : `예측하려는 ${label(d, d.target)}의 값이 숫자라서 회귀모형입니다.`,
  }),
  target: (d) => {
    const others = d.columns.filter((c) => c.name !== d.target).slice(0, 3).map((c) => c.name);
    return {
      text: '이 과제에서 예측에 쓸 종속변수를 고르세요.',
      choices: [others[0], d.target, others[1], others[2]],
      answer: d.target,
      explain: `과제가 예측하려는 값은 ${label(d, d.target)}에 있습니다. 나머지는 예측에 쓰는 독립변수입니다.`,
    };
  },
  missing: (d) => {
    const c = withMissing(d);
    return {
      text: `${label(d, c.name)}의 결측치 개수를 쓰세요.`, choices: [],
      answer: String(missingCount(d.rows, c.name)),
      explain: `${c.label} 열에서 값이 비어 있는 행은 ${missingCount(d.rows, c.name)}개입니다.`,
    };
  },
  median: (d) => {
    const c = numCols(d)[0];
    const m = round2(median(numbers(d.rows, c.name))!);
    return { text: `${label(d, c.name)}의 중앙값을 쓰세요.`, choices: [], answer: String(m), explain: `값을 크기순으로 놓았을 때 가운데 값은 ${m}입니다.` };
  },
  corr: (d) => {
    const [base, ...rest] = numCols(d);
    const scored = rest.map((c) => ({ c, r: pearson(d.rows, base.name, c.name) ?? -1 })).sort((a, b) => b.r - a.r);
    return {
      text: `보기 중 ${label(d, base.name)}과 양의 상관관계가 가장 큰 변수를 고르세요.`,
      choices: rest.map((c) => c.name),
      answer: scored[0].c.name,
      explain: `${scored[0].c.label} 열의 상관계수가 ${round2(scored[0].r)}(으)로 가장 큽니다.`,
    };
  },
  count1: (d) => {
    const c = catCols(d)[0];
    const v = valueCounts(d.rows, c.name)[1];
    return {
      text: `${label(d, c.name)}의 값이 "${v.value}"인 행은 몇 건인지 쓰세요.`, choices: [],
      answer: String(v.count), explain: `${c.label} 열의 값이 "${v.value}"인 행은 ${v.count}건입니다.`,
    };
  },
  group: (d) => {
    const g = groupRows(d);
    const c = numCols(d)[1];
    const m = round2(median(numbers(g.rows, c.name))!);
    return {
      text: `${label(d, g.col)}의 값이 "${g.value}"인 그룹에서 ${label(d, c.name)}의 중앙값을 쓰세요.`, choices: [],
      answer: String(m), explain: `"${g.value}" 그룹만 골랐을 때 ${c.label} 열의 중앙값은 ${m}입니다.`,
    };
  },
  top: (d) => {
    const c = catCols(d).find((x) => valueCounts(d.rows, x.name).length >= 3)!;
    const counts = valueCounts(d.rows, c.name);
    return {
      text: `보기 중 ${label(d, c.name)}에서 건수가 가장 많은 값을 고르세요.`,
      choices: counts.slice(0, 4).map((x) => x.value).sort((a, b) => a.localeCompare(b, 'ko')),
      answer: counts[0].value, explain: `"${counts[0].value}" 값이 ${counts[0].count}건으로 가장 많습니다.`,
    };
  },
  count2: (d) => {
    const cats = catCols(d);
    const a = cats[cats.length - 1];
    const b = cats[cats.length - 2];
    const conds = [
      { column: a.name, value: valueCounts(d.rows, a.name)[0].value },
      { column: b.name, value: valueCounts(d.rows, b.name)[0].value },
    ];
    const n = countWhere(d.rows, conds);
    return {
      text: `${label(d, a.name)}의 값이 "${conds[0].value}"이고 ${label(d, b.name)}의 값이 "${conds[1].value}"인 행은 몇 건인지 쓰세요.`,
      choices: [], answer: String(n), explain: `두 조건을 모두 만족하는 행은 ${n}건입니다.`,
    };
  },
  fill: (d) => {
    const c = withMissing(d);
    const before = mode(d.rows, c.name)!;
    const after = mode(fillWithMode(d.rows, c.name), c.name)!;
    return {
      text: `${label(d, c.name)}의 결측치를 최빈값으로 채우세요. 채운 뒤 최빈값에 해당하는 행은 몇 건인지 쓰세요.`,
      choices: [], answer: String(after.count),
      explain: `최빈값은 "${before.value}"(${before.count}건)이고, 결측치 ${after.count - before.count}개를 채우면 ${after.count}건이 됩니다.`,
    };
  },
};

export function makeQuestion(skillId: string, datasetId: string): Question | null {
  const d = datasetById(datasetId);
  const build = BUILDERS[skillId] ?? MODEL_BUILDERS[skillId];
  if (!d || !build) return null;
  return { id: `${skillId}.${datasetId}`, skill: skillId, dataset: datasetId, ...build(d) };
}

export function questionById(id: string): Question | null {
  const [skill, dataset] = id.split('.');
  return makeQuestion(skill, dataset);
}

// 채점. 숫자는 소수 둘째 자리까지 같으면 맞다. 쉼표와 빈칸은 무시한다.
export function isCorrect(q: Question, input: unknown): boolean {
  const given = typeof input === 'string' || typeof input === 'number' ? String(input).replace(/[\s,]/g, '') : '';
  if (!given) return false;
  if (q.choices.length) return given === q.answer.replace(/\s/g, '');
  const a = Number(q.answer);
  const b = Number(given);
  return Number.isFinite(b) && Math.abs(a - b) < 0.005;
}

// ─── 정복 규칙: 같은 유형을 서로 다른 데이터로 연속 3회 맞히면 정복 ───
export interface SkillProgress {
  streak: string[];           // 이번 연속 정답에 쓰인 데이터 id
  mastered_at: string | null;
  attempts: number;
  correct: number;
}
export const emptyProgress = (): SkillProgress => ({ streak: [], mastered_at: null, attempts: 0, correct: 0 });

export function applyAnswer(p: SkillProgress, datasetId: string, correct: boolean, now: string): SkillProgress {
  const next: SkillProgress = { ...p, attempts: p.attempts + 1, correct: p.correct + (correct ? 1 : 0) };
  if (!correct) return { ...next, streak: [] }; // 틀리면 연속 기록만 처음으로. 정복한 것은 그대로 둔다
  const streak = p.streak.includes(datasetId) ? p.streak : [...p.streak, datasetId];
  return {
    ...next, streak,
    mastered_at: p.mastered_at ?? (streak.length >= MASTERY_STREAK ? now : null),
  };
}

// 다음 문제: 아직 정복하지 못한 첫 유형을, 이번 연속 기록에 쓰지 않은 데이터로 낸다.
export function nextQuestion(progress: Record<string, SkillProgress>, rotate = 0): Question | null {
  const skill = SKILLS.find((s) => !progress[s.id]?.mastered_at);
  if (!skill) return null;
  const used = progress[skill.id]?.streak ?? [];
  const fresh = allDatasets().filter((d) => !used.includes(d.id));
  const pool = fresh.length ? fresh : allDatasets();
  return makeQuestion(skill.id, pool[rotate % pool.length].id);
}
