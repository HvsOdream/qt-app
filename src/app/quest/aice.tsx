'use client';

// AICE Basic 실습: 분석·전처리는 데이터를 직접 살펴보고, 모델·성능 평가는 결과 표를 읽고 답을 찾는다.
// 같은 유형을 서로 다른 데이터로 연속 3회 맞히면 그 유형을 정복한다.
import { useEffect, useMemo, useState } from 'react';
import type { AiceState, DatasetView } from '@/lib/quest/aice/view';
import {
  fillWithMode, matches, mean, median, missingCount, numbers, pearson, round2, valueCounts, type Condition,
} from '@/lib/quest/aice/stats';
import { btnGhost, btnPrimary, inputCls, json, type Api } from './ui';

type Result = { correct: boolean; answer: string; explain: string; just_mastered: boolean; next: AiceState };
const selectCls = `${inputCls} w-full text-sm`;
const card = 'bg-white rounded-2xl shadow-sm p-5 space-y-3';

export function AicePractice({ api, onBack }: { api: Api; onBack: () => void }) {
  const [state, setState] = useState<AiceState | null>(null);
  const [dataset, setDataset] = useState<DatasetView | null>(null);
  const [error, setError] = useState('');
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    let alive = true;
    api('/api/quest/aice/next').then((r) => json<AiceState>(r))
      .then((s) => { if (alive) setState(s); })
      .catch((e: Error) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [api]);

  const datasetId = state?.question?.dataset ?? null;
  useEffect(() => {
    if (!datasetId) return;
    let alive = true;
    api(`/api/quest/aice/dataset/${datasetId}`).then((r) => json<{ dataset: DatasetView }>(r))
      .then((d) => { if (alive) setDataset(d.dataset); })
      .catch((e: Error) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [api, datasetId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!state?.question || !answer.trim()) return;
    setBusy(true); setError('');
    try {
      const res = await api('/api/quest/aice/answer', {
        method: 'POST', body: JSON.stringify({ question_id: state.question.id, answer }),
      });
      const d = await json<Omit<Result, 'next'> & AiceState>(res);
      setResult({ correct: d.correct, answer: d.answer, explain: d.explain, just_mastered: d.just_mastered, next: { skills: d.skills, need: d.need, question: d.question } });
      setState((s) => (s ? { ...s, skills: d.skills } : s));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function goNext() {
    if (!result) return;
    setState(result.next); setResult(null); setAnswer('');
    window.scrollTo({ top: 0 });
  }

  const q = state?.question ?? null;
  const ready = dataset && q && dataset.id === q.dataset;
  const done = state ? state.skills.filter((s) => s.mastered).length : 0;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between">
          <button onClick={onBack} className="text-sm text-slate-600 underline">← 메인으로</button>
          <p className="font-black text-[#1B3F8B]">AICE Basic 실습</p>
        </div>
      </header>

      <main className="max-w-lg mx-auto p-4 space-y-4">
        {error && <p role="alert" className="text-sm text-rose-600 break-keep">{error}</p>}
        {!state && !error && <p role="status" className="text-sm text-slate-500">불러오는 중…</p>}

        {state && (
          <section className={card} aria-label="유형별 진행">
            <div className="flex items-baseline justify-between">
              <h2 className="font-extrabold">정복한 유형 {done} / {state.skills.length}</h2>
              <p className="text-xs text-slate-500">서로 다른 데이터로 연속 {state.need}회</p>
            </div>
            <ol className="grid grid-cols-2 gap-2">
              {state.skills.map((s) => {
                const current = q?.skill === s.id;
                return (
                  <li key={s.id} data-skill={s.id} data-mastered={s.mastered}
                    className={`rounded-lg border px-3 py-2 text-sm ${s.mastered ? 'border-emerald-300 bg-emerald-50' : current ? 'border-[#1B3F8B] bg-blue-50' : 'border-slate-200'}`}>
                    <p className="font-bold break-keep">{s.name}</p>
                    <p className="text-xs text-slate-500">{s.mastered ? '정복' : `연속 ${s.streak} / ${state.need}`}</p>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        {state && !q && (
          <section className={card}>
            <h2 className="text-lg font-extrabold break-keep">유형 {state.skills.length}가지를 모두 정복했어요</h2>
            <p className="text-sm text-slate-500 break-keep">분석, 전처리, 모델 학습, 성능 평가까지 AICE Basic의 문제 유형을 한 바퀴 돌았습니다. 실제 시험에서는 KT의 AI 도구로 같은 일을 합니다.</p>
            <button onClick={onBack} className={btnPrimary}>메인으로</button>
          </section>
        )}

        {ready && (
          <>
            <section className={card}>
              <p className="text-sm font-bold text-[#1B3F8B]">{dataset.title}</p>
              <p className="text-sm text-slate-600 break-keep">{dataset.background}</p>
            </section>

            <section className={card} aria-label="문제">
              <p className="text-xs font-bold text-slate-500">{q.skillName}</p>
              <h2 className="font-extrabold break-keep" data-testid="question">{q.text}</h2>
              {q.table && (
                <div className="overflow-x-auto border border-slate-200 rounded-lg" data-testid="result-table">
                  <table className="w-full text-sm">
                    <caption className="text-left text-xs text-slate-500 px-2 py-1">{q.table.caption}</caption>
                    <thead className="bg-slate-100"><tr>{q.table.headers.map((h, i) => <th key={i} className="px-2 py-1 text-left font-bold">{h}</th>)}</tr></thead>
                    <tbody>
                      {q.table.rows.map((r, i) => (
                        <tr key={i} className="border-t border-slate-100">{r.map((c, j) => <td key={j} className="px-2 py-1">{c}</td>)}</tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="text-sm text-slate-500 break-keep">길잡이: {q.tip}</p>
              {!result ? (
                <form onSubmit={submit} className="space-y-3">
                  {q.choices.length ? (
                    <div className="grid gap-2" role="radiogroup" aria-label="보기">
                      {q.choices.map((c) => (
                        <button type="button" key={c} role="radio" aria-checked={answer === c} onClick={() => setAnswer(c)}
                          className={`min-h-11 px-3 py-2 rounded-lg border text-left text-sm ${answer === c ? 'border-[#1B3F8B] bg-blue-50 font-bold' : 'border-slate-300 bg-white'}`}>
                          {c}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <label className="block space-y-1">
                      <span className="text-sm font-bold">답</span>
                      <input value={answer} onChange={(e) => setAnswer(e.target.value)} inputMode="decimal" autoComplete="off"
                        placeholder="숫자로 적어 주세요" className={`${inputCls} w-full`} />
                    </label>
                  )}
                  <button type="submit" disabled={busy || !answer.trim()} className={`${btnPrimary} w-full`}>답 내기</button>
                </form>
              ) : (
                <div className="space-y-3" data-testid="result" data-correct={result.correct}>
                  <p className={`font-extrabold ${result.correct ? 'text-emerald-700' : 'text-rose-600'}`}>
                    {result.correct ? '맞았어요' : `아쉬워요. 정답은 ${result.answer}입니다`}
                  </p>
                  <p className="text-sm break-keep rounded-lg bg-slate-100 px-3 py-2">{result.explain}</p>
                  {result.just_mastered && <p className="text-sm font-bold text-emerald-700 break-keep">“{q.skillName}” 유형을 정복했어요.</p>}
                  {!result.correct && <p className="text-sm text-slate-500 break-keep">이 유형의 연속 기록은 처음부터 다시 셉니다.</p>}
                  <button onClick={goNext} className={`${btnPrimary} w-full`}>{result.next.question ? '다음 문제' : '마치기'}</button>
                </div>
              )}
            </section>

            {q.explore && <Explorer key={q.id} dataset={dataset} />}
          </>
        )}
      </main>
    </div>
  );
}

// 데이터 살펴보기 도구: 조건 걸기, 열 요약, 상관관계, 결측치 채우기
function Explorer({ dataset }: { dataset: DatasetView }) {
  const cats = dataset.columns.filter((c) => c.type === 'category');
  const nums = dataset.columns.filter((c) => c.type === 'number');
  const [filled, setFilled] = useState<string[]>([]);
  const [conds, setConds] = useState<Condition[]>([{ column: '', value: '' }, { column: '', value: '' }]);
  const [col, setCol] = useState(dataset.columns[0].name);
  const [base, setBase] = useState(nums[0]?.name ?? '');

  const rows = useMemo(() => filled.reduce((r, name) => fillWithMode(r, name), dataset.rows), [dataset.rows, filled]);
  const active = conds.filter((c) => c.column && c.value);
  const view = useMemo(() => rows.filter((r) => matches(r, active)), [rows, active]);
  const info = dataset.columns.find((c) => c.name === col)!;
  const labelOf = (name: string) => `${dataset.columns.find((c) => c.name === name)?.label} (${name})`;
  const setCond = (i: number, patch: Partial<Condition>) =>
    setConds((prev) => prev.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  const values = numbers(view, col);
  const missing = missingCount(view, col);

  return (
    <section className={card} aria-label="데이터 살펴보기">
      <div className="flex items-baseline justify-between">
        <h2 className="font-extrabold">데이터 살펴보기</h2>
        <p className="text-sm text-slate-500">전체 {dataset.rows.length}행</p>
      </div>

      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="text-xs whitespace-nowrap">
          <thead className="bg-slate-100">
            <tr>{dataset.columns.map((c) => <th key={c.name} className="px-2 py-1 text-left font-bold">{c.label}<br /><span className="font-normal text-slate-500">{c.name}</span></th>)}</tr>
          </thead>
          <tbody>
            {view.slice(0, 6).map((r, i) => (
              <tr key={i} className="border-t border-slate-100">
                {dataset.columns.map((c) => <td key={c.name} className="px-2 py-1">{r[c.name] === null ? <span className="text-rose-500">비어 있음</span> : r[c.name]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">앞의 6행만 보여 줍니다.</p>

      <div className="space-y-2">
        <h3 className="text-sm font-bold">조건 걸기</h3>
        {conds.map((c, i) => (
          <div key={i} className="grid grid-cols-2 gap-2">
            <select aria-label={`조건 ${i + 1} 열`} value={c.column} onChange={(e) => setCond(i, { column: e.target.value, value: '' })} className={selectCls}>
              <option value="">조건 {i + 1}: 열 고르기</option>
              {cats.map((x) => <option key={x.name} value={x.name}>{labelOf(x.name)}</option>)}
            </select>
            <select aria-label={`조건 ${i + 1} 값`} value={c.value} disabled={!c.column} onChange={(e) => setCond(i, { value: e.target.value })} className={selectCls}>
              <option value="">값 고르기</option>
              {c.column && valueCounts(rows, c.column).map((v) => <option key={v.value} value={v.value}>{v.value}</option>)}
            </select>
          </div>
        ))}
        <p className="text-sm" data-testid="row-count">
          {active.length ? '조건에 맞는 행' : '조건 없음, 전체'} <b>{view.length}</b>건
          {active.length > 0 && <button onClick={() => setConds(conds.map(() => ({ column: '', value: '' })))} className="ml-2 underline text-slate-600">조건 지우기</button>}
        </p>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-bold">열 요약</h3>
        <select aria-label="요약할 열" value={col} onChange={(e) => setCol(e.target.value)} className={selectCls}>
          {dataset.columns.map((x) => <option key={x.name} value={x.name}>{labelOf(x.name)}</option>)}
        </select>
        <dl className="text-sm grid grid-cols-2 gap-x-4 gap-y-1" data-testid="summary">
          <dt className="text-slate-500">결측치</dt><dd data-stat="missing">{missing}개</dd>
          {info.type === 'number' && values.length > 0 && (
            <>
              <dt className="text-slate-500">중앙값</dt><dd data-stat="median">{round2(median(values)!)}</dd>
              <dt className="text-slate-500">평균</dt><dd>{round2(mean(values)!)}</dd>
              <dt className="text-slate-500">최솟값 ~ 최댓값</dt><dd>{Math.min(...values)} ~ {Math.max(...values)}</dd>
            </>
          )}
        </dl>
        {info.type === 'category' && (
          <>
            <ul className="text-sm space-y-1" data-testid="counts">
              {valueCounts(view, col).map((v) => (
                <li key={v.value} className="flex justify-between border-b border-slate-100 py-1"><span>{v.value}</span><b>{v.count}건</b></li>
              ))}
            </ul>
            {filled.includes(col)
              ? <button onClick={() => setFilled(filled.filter((x) => x !== col))} className={btnGhost}>채우기 되돌리기</button>
              : <button onClick={() => setFilled([...filled, col])} disabled={missingCount(rows, col) === 0} className={btnGhost}>결측치를 최빈값으로 채우기</button>}
          </>
        )}
      </div>

      {nums.length > 1 && (
        <div className="space-y-2">
          <h3 className="text-sm font-bold">상관관계</h3>
          <select aria-label="기준 열" value={base} onChange={(e) => setBase(e.target.value)} className={selectCls}>
            {nums.map((x) => <option key={x.name} value={x.name}>{labelOf(x.name)}</option>)}
          </select>
          <ul className="text-sm space-y-1" data-testid="corr">
            {nums.filter((x) => x.name !== base).map((x) => {
              const r = pearson(view, base, x.name);
              return <li key={x.name} className="flex justify-between border-b border-slate-100 py-1"><span>{labelOf(x.name)}</span><b>{r === null ? '계산 못 함' : round2(r).toFixed(2)}</b></li>;
            })}
          </ul>
          <p className="text-xs text-slate-500 break-keep">1에 가까울수록 함께 커지고, -1에 가까울수록 반대로 움직입니다.</p>
        </div>
      )}
    </section>
  );
}
