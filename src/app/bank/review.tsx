'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BankItem, BankStatus } from '@/lib/bank/types';
import { SOURCE_LABEL } from '@/lib/bank/types';
import { blockingIssues, issuesOf, itemKey, similarity } from '@/lib/bank/text';
import { Badge, Card, Empty, StatusBadge, btnGhost, btnPrimary, inputCls, json, refOf, type Api } from './ui';

interface Draft {
  exam: string; node: string; year: string; round: string; number: string;
  body: string; choices: string[]; answer: string; explanation: string; difficulty: number;
}

const toDraft = (it: BankItem): Draft => ({
  exam: it.exam, node: it.node, year: it.year?.toString() ?? '', round: it.round?.toString() ?? '',
  number: it.number?.toString() ?? '', body: it.body, choices: [...it.choices], answer: it.answer,
  explanation: it.explanation ?? '', difficulty: it.difficulty,
});

const same = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b);

export function ReviewTab({
  api, exams, nodesByExam, onChanged,
}: { api: Api; exams: string[]; nodesByExam: Record<string, string[]>; onChanged: () => void }) {
  const [exam, setExam] = useState('');
  const [queue, setQueue] = useState<BankItem[]>([]);
  const [originals, setOriginals] = useState<Record<string, BankItem>>({});
  const [total, setTotal] = useState(0);
  const [idx, setIdx] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [doneCount, setDoneCount] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const q = new URLSearchParams({ status: 'pending', order: 'review', limit: '50' });
      if (exam) q.set('exam', exam);
      const data = await json<{ items: BankItem[]; total: number; originals: BankItem[] }>(await api(`/api/bank?${q}`));
      setQueue(data.items);
      setTotal(data.total);
      setOriginals(Object.fromEntries(data.originals.map((o) => [o.id, o])));
      setIdx(0);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [api, exam]);
  useEffect(() => { load(); }, [load]);

  const item = queue[idx] as BankItem | undefined;
  useEffect(() => { setDraft(item ? toDraft(item) : null); setError(''); }, [item]);

  const merged = useMemo(
    () => (item && draft ? { ...item, ...draft, choices: draft.choices.map((c) => c.trim()).filter(Boolean) } : null),
    [item, draft],
  );
  const issues = merged ? issuesOf(merged) : [];
  const blocked = merged ? blockingIssues(merged).length > 0 : true;
  const original = item?.duplicate_of ? originals[item.duplicate_of] : undefined;
  const dupScore = useMemo(
    () => (merged && original ? Math.round(similarity(itemKey(merged.body, merged.choices), itemKey(original.body, original.choices)) * 100) : null),
    [merged, original],
  );

  const act = useCallback(async (status: BankStatus | null, extra: Record<string, unknown> = {}) => {
    if (!item || !draft || busy) return;
    const body: Record<string, unknown> = { ...extra };
    if (!same(draft, toDraft(item))) {
      Object.assign(body, {
        exam: draft.exam, node: draft.node, year: draft.year || null, round: draft.round || null,
        number: draft.number || null, body: draft.body, choices: draft.choices.map((c) => c.trim()).filter(Boolean),
        answer: draft.answer, explanation: draft.explanation, difficulty: draft.difficulty,
      });
    }
    if (status) body.status = status;
    if (Object.keys(body).length === 0) return;
    setBusy(true);
    setError('');
    try {
      const { item: saved } = await json<{ item: BankItem }>(
        await api(`/api/bank/${item.id}`, { method: 'PATCH', body: JSON.stringify(body) }),
      );
      if (status) {
        // 처리한 문항은 대기열에서 빼고 같은 자리의 다음 문항으로 넘어간다
        const rest = queue.filter((q) => q.id !== item.id);
        setTotal((t) => Math.max(0, t - 1));
        setDoneCount((n) => n + 1);
        if (rest.length === 0) await load();
        else { setQueue(rest); setIdx(Math.min(idx, rest.length - 1)); }
      } else {
        setQueue((cur) => cur.map((q) => (q.id === saved.id ? saved : q)));
      }
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [api, busy, draft, idx, item, load, onChanged, queue]);

  // 단축키: 입력 칸 밖에서는 A·H·D·←·→, 입력 중에는 Ctrl+Enter로 승인
  const actRef = useRef(act);
  useEffect(() => { actRef.current = act; }, [act]);
  const blockedRef = useRef(blocked);
  useEffect(() => { blockedRef.current = blocked; }, [blocked]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName || '');
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        if (!blockedRef.current) actRef.current('approved');
        return;
      }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'a' && !blockedRef.current) actRef.current('approved');
      else if (k === 'h') actRef.current('held');
      else if (k === 'd') actRef.current('discarded');
      else if (e.key === 'ArrowRight') setIdx((i) => Math.min(i + 1, Math.max(0, queueLen.current - 1)));
      else if (e.key === 'ArrowLeft') setIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const queueLen = useRef(0);
  useEffect(() => { queueLen.current = queue.length; }, [queue.length]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const nodeOptions = nodesByExam[draft?.exam || ''] || [];
  const dirty = !!item && !!draft && !same(draft, toDraft(item));

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <select className={inputCls} aria-label="시험 고르기" value={exam} onChange={(e) => setExam(e.target.value)}>
          <option value="">모든 시험</option>
          {exams.map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
        <p className="text-sm text-slate-600">
          검수 대기 <b>{total.toLocaleString()}개</b>
          {doneCount > 0 && <span className="text-slate-400"> · 이번에 처리 {doneCount.toLocaleString()}개</span>}
        </p>
        <p className="ml-auto text-xs text-slate-400">
          단축키: A 승인 · H 보류 · D 폐기 · ← → 이동 · 입력 중에는 Ctrl+Enter 승인
        </p>
      </div>

      {loading ? (
        <Card><p className="text-sm text-slate-500">불러오는 중…</p></Card>
      ) : !item || !draft ? (
        <Card>
          <Empty>{error || '검수할 문항이 없습니다. 대기 중인 문항을 모두 처리했습니다.'}</Empty>
        </Card>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_22rem] gap-4 items-start">
          <Card>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-slate-500">{idx + 1} / {queue.length}</span>
              <StatusBadge status={item.status} />
              <Badge>{SOURCE_LABEL[item.source]}</Badge>
              <Badge>{refOf(item)}</Badge>
              {item.duplicate_of && <Badge tone="violet">중복 의심</Badge>}
              {issues.map((i) => <Badge key={i} tone="rose">{i}</Badge>)}
              <span className="ml-auto flex gap-2">
                <button className={`${btnGhost} h-8 px-3`} disabled={idx === 0} onClick={() => setIdx(idx - 1)}>이전</button>
                <button className={`${btnGhost} h-8 px-3`} disabled={idx >= queue.length - 1} onClick={() => setIdx(idx + 1)}>다음</button>
              </span>
            </div>

            <label className="block">
              <span className="text-xs font-bold text-slate-500">문제</span>
              <textarea
                value={draft.body}
                onChange={(e) => set('body', e.target.value)}
                rows={Math.min(10, Math.max(3, Math.ceil(draft.body.length / 60)))}
                className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm leading-relaxed outline-none focus:border-[#1B3F8B]"
              />
            </label>

            <fieldset>
              <legend className="text-xs font-bold text-slate-500">보기와 정답 (정답인 보기를 고르세요)</legend>
              <div className="mt-1 space-y-2">
                {draft.choices.map((c, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="answer"
                      aria-label={`${i + 1}번 보기를 정답으로`}
                      checked={draft.answer === String(i + 1)}
                      onChange={() => set('answer', String(i + 1))}
                      className="h-4 w-4 accent-[#1B3F8B]"
                    />
                    <span className="w-5 text-sm font-bold text-slate-500">{i + 1}</span>
                    <input
                      className={`${inputCls} flex-1 ${draft.answer === String(i + 1) ? '!border-emerald-500 !bg-emerald-50' : ''}`}
                      aria-label={`${i + 1}번 보기`}
                      value={c}
                      onChange={(e) => set('choices', draft.choices.map((x, j) => (j === i ? e.target.value : x)))}
                    />
                    <button
                      className="text-xs text-slate-400 hover:text-rose-600 px-1"
                      aria-label={`${i + 1}번 보기 지우기`}
                      onClick={() => {
                        const k = parseInt(draft.answer, 10);
                        setDraft({
                          ...draft,
                          choices: draft.choices.filter((_, j) => j !== i),
                          // 지운 보기가 정답이면 정답을 비우고, 뒤 번호 정답은 한 칸 당긴다
                          answer: /^\d+$/.test(draft.answer) ? (k === i + 1 ? '' : k > i + 1 ? String(k - 1) : draft.answer) : draft.answer,
                        });
                      }}
                    >
                      지우기
                    </button>
                  </div>
                ))}
                {draft.choices.length < 6 && (
                  <button className="text-sm font-bold text-[#1B3F8B]" onClick={() => set('choices', [...draft.choices, ''])}>
                    + 보기 추가
                  </button>
                )}
                {draft.choices.length < 2 && (
                  <label className="block">
                    <span className="text-xs text-slate-500">보기가 없는 문항의 정답</span>
                    <input className={`${inputCls} mt-1 w-full`} aria-label="정답" value={draft.answer} onChange={(e) => set('answer', e.target.value)} />
                  </label>
                )}
              </div>
            </fieldset>

            <label className="block">
              <span className="text-xs font-bold text-slate-500">해설</span>
              <textarea
                value={draft.explanation}
                onChange={(e) => set('explanation', e.target.value)}
                rows={2}
                className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm outline-none focus:border-[#1B3F8B]"
              />
            </label>

            <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 items-end">
              <label className="col-span-2">
                <span className="text-xs font-bold text-slate-500">시험</span>
                <input className={`${inputCls} mt-1 w-full`} list="bank-exams-review" value={draft.exam} onChange={(e) => set('exam', e.target.value)} />
              </label>
              <label className="col-span-2">
                <span className="text-xs font-bold text-slate-500">과목</span>
                <input className={`${inputCls} mt-1 w-full`} list="bank-nodes-review" value={draft.node} onChange={(e) => set('node', e.target.value)} />
              </label>
              <label>
                <span className="text-xs font-bold text-slate-500">연도</span>
                <input className={`${inputCls} mt-1 w-full`} inputMode="numeric" value={draft.year} onChange={(e) => set('year', e.target.value.replace(/\D/g, '').slice(0, 4))} />
              </label>
              <label>
                <span className="text-xs font-bold text-slate-500">회차</span>
                <input className={`${inputCls} mt-1 w-full`} inputMode="numeric" value={draft.round} onChange={(e) => set('round', e.target.value.replace(/\D/g, '').slice(0, 2))} />
              </label>
              <label>
                <span className="text-xs font-bold text-slate-500">번호</span>
                <input className={`${inputCls} mt-1 w-full`} inputMode="numeric" value={draft.number} onChange={(e) => set('number', e.target.value.replace(/\D/g, '').slice(0, 3))} />
              </label>
              <fieldset className="col-span-2 lg:col-span-5">
                <legend className="text-xs font-bold text-slate-500">난이도</legend>
                <div className="mt-1 flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      aria-pressed={draft.difficulty === n}
                      onClick={() => set('difficulty', n)}
                      className={`h-10 w-10 rounded-lg text-sm font-bold border ${draft.difficulty === n ? 'bg-[#1B3F8B] text-white border-[#1B3F8B]' : 'bg-white border-slate-300 text-slate-600'}`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </fieldset>
              <datalist id="bank-exams-review">{exams.map((x) => <option key={x} value={x} />)}</datalist>
              <datalist id="bank-nodes-review">{nodeOptions.map((x) => <option key={x} value={x} />)}</datalist>
            </div>

            {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
              <button className={btnPrimary} disabled={busy || blocked} onClick={() => act('approved')} title={blocked ? '본문과 정답을 먼저 채워 주세요' : ''}>
                승인 (A)
              </button>
              <button className={btnGhost} disabled={busy} onClick={() => act('held')}>보류 (H)</button>
              <button className={`${btnGhost} text-rose-600`} disabled={busy} onClick={() => act('discarded')}>폐기 (D)</button>
              <button className={`${btnGhost} ml-auto`} disabled={busy || !dirty} onClick={() => act(null)}>고친 내용만 저장</button>
            </div>
          </Card>

          <div className="space-y-4">
            {item.duplicate_of && (
              <Card title="비슷한 기존 문항" desc={dupScore !== null ? `지금 내용과 ${dupScore}% 비슷합니다.` : undefined}>
                {original ? (
                  <div className="text-sm space-y-2">
                    <div className="flex gap-2"><StatusBadge status={original.status} /><Badge>{refOf(original)}</Badge></div>
                    <p className="leading-relaxed">{original.body}</p>
                    <ol className="list-decimal pl-5 text-slate-600 space-y-0.5">
                      {original.choices.map((c, i) => (
                        <li key={i} className={original.answer === String(i + 1) ? 'font-bold text-emerald-700' : ''}>{c}</li>
                      ))}
                    </ol>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">비교할 문항을 찾지 못했습니다.</p>
                )}
                <div className="flex gap-2">
                  <button className={btnGhost} disabled={busy} onClick={() => act(null, { notDuplicate: true })}>다른 문제입니다</button>
                  <button className={`${btnGhost} text-rose-600`} disabled={busy} onClick={() => act('discarded')}>같은 문제, 폐기</button>
                </div>
              </Card>
            )}
            <Card title="검수 기준">
              <ul className="text-sm text-slate-600 space-y-1.5 list-disc pl-4">
                <li>본문과 정답이 원문과 같은지 확인합니다.</li>
                <li>시험과 과목을 맞게 고릅니다. 과목이 QuestAI의 노드가 됩니다.</li>
                <li>승인한 문항만 현황 목표와 내보내기에 들어갑니다.</li>
                <li>폐기한 문항도 지워지지 않고, 전체 문항에서 되돌릴 수 있습니다.</li>
              </ul>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
