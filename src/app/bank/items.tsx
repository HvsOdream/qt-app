'use client';

import { Fragment, useCallback, useEffect, useState } from 'react';
import type { BankItem, BankStatus } from '@/lib/bank/types';
import { SOURCE_LABEL, STATUSES, STATUS_LABEL } from '@/lib/bank/types';
import { Badge, Card, Empty, StatusBadge, btnGhost, inputCls, json, refOf, type Api } from './ui';

const PAGE = 50;

export function ItemsTab({
  api, exams, nodesByExam, onChanged,
}: { api: Api; exams: string[]; nodesByExam: Record<string, string[]>; onChanged: (msg?: string) => void }) {
  const [exam, setExam] = useState('');
  const [node, setNode] = useState('');
  const [status, setStatus] = useState<BankStatus | ''>('');
  const [dupOnly, setDupOnly] = useState(false);
  const [input, setInput] = useState('');
  const [q, setQ] = useState('');
  const [offset, setOffset] = useState(0);
  const [items, setItems] = useState<BankItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // 입력을 멈춘 뒤 검색한다
  useEffect(() => {
    const t = setTimeout(() => { setQ(input.trim()); setOffset(0); }, 300);
    return () => clearTimeout(t);
  }, [input]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const p = new URLSearchParams({ limit: String(PAGE), offset: String(offset) });
      if (exam) p.set('exam', exam);
      if (node) p.set('node', node);
      if (status) p.set('status', status);
      if (dupOnly) p.set('dup', '1');
      if (q) p.set('q', q);
      const data = await json<{ items: BankItem[]; total: number }>(await api(`/api/bank?${p}`));
      setItems(data.items);
      setTotal(data.total);
      setSel(new Set());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [api, exam, node, status, dupOnly, q, offset]);
  useEffect(() => { load(); }, [load]);

  const bulk = async (next: BankStatus) => {
    if (!sel.size || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await json<{ updated: number; blocked: number }>(
        await api('/api/bank', { method: 'PATCH', body: JSON.stringify({ ids: [...sel], status: next }) }),
      );
      onChanged(
        `${res.updated.toLocaleString()}문항을 "${STATUS_LABEL[next]}"(으)로 바꿨습니다.` +
          (res.blocked ? ` 정답이나 본문에 문제가 있는 ${res.blocked.toLocaleString()}문항은 그대로 두었습니다.` : ''),
      );
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const allOn = items.length > 0 && items.every((i) => sel.has(i.id));
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const pageNo = Math.floor(offset / PAGE) + 1;

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2">
        <select className={inputCls} aria-label="시험" value={exam} onChange={(e) => { setExam(e.target.value); setNode(''); setOffset(0); }}>
          <option value="">모든 시험</option>
          {exams.map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
        <select className={inputCls} aria-label="과목" value={node} disabled={!exam} onChange={(e) => { setNode(e.target.value); setOffset(0); }}>
          <option value="">모든 과목</option>
          {(nodesByExam[exam] || []).map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
        <select className={inputCls} aria-label="상태" value={status} onChange={(e) => { setStatus(e.target.value as BankStatus | ''); setOffset(0); }}>
          <option value="">모든 상태</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={dupOnly} onChange={(e) => { setDupOnly(e.target.checked); setOffset(0); }} />
          중복 의심만
        </label>
        <input className={`${inputCls} flex-1 min-w-48`} placeholder="문제 본문 검색" aria-label="검색" value={input} onChange={(e) => setInput(e.target.value)} />
      </div>

      <div className="flex flex-wrap items-center gap-2 min-h-10">
        <p className="text-sm text-slate-600">
          {total.toLocaleString()}문항{sel.size > 0 && <b> · {sel.size}개 고름</b>}
        </p>
        {sel.size > 0 && (
          <span className="flex gap-2 ml-2">
            <button className={`${btnGhost} h-8 px-3`} disabled={busy} onClick={() => bulk('approved')}>승인</button>
            <button className={`${btnGhost} h-8 px-3`} disabled={busy} onClick={() => bulk('held')}>보류</button>
            <button className={`${btnGhost} h-8 px-3 text-rose-600`} disabled={busy} onClick={() => bulk('discarded')}>폐기</button>
            <button className={`${btnGhost} h-8 px-3`} disabled={busy} onClick={() => bulk('pending')}>검수 대기로 되돌리기</button>
          </span>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}

      {loading && items.length === 0 ? (
        <p className="text-sm text-slate-500">불러오는 중…</p>
      ) : items.length === 0 ? (
        <Empty>{total === 0 && !exam && !status && !q && !dupOnly ? '아직 문항이 없습니다.' : '조건에 맞는 문항이 없습니다.'}</Empty>
      ) : (
        <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                <th className="p-2 w-8">
                  <input
                    type="checkbox"
                    aria-label="이 쪽 모두 고르기"
                    checked={allOn}
                    onChange={(e) => setSel(e.target.checked ? new Set(items.map((i) => i.id)) : new Set())}
                  />
                </th>
                <th className="p-2 font-medium">상태</th>
                <th className="p-2 font-medium">시험 · 과목</th>
                <th className="p-2 font-medium">출처</th>
                <th className="p-2 font-medium">문제</th>
                <th className="p-2 font-medium text-right">난이도</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <Fragment key={it.id}>
                  <tr className="border-b border-slate-100 align-top hover:bg-slate-50">
                    <td className="p-2">
                      <input
                        type="checkbox"
                        aria-label="문항 고르기"
                        checked={sel.has(it.id)}
                        onChange={(e) =>
                          setSel((cur) => {
                            const next = new Set(cur);
                            if (e.target.checked) next.add(it.id); else next.delete(it.id);
                            return next;
                          })
                        }
                      />
                    </td>
                    <td className="p-2 space-y-1">
                      <StatusBadge status={it.status} />
                      {it.duplicate_of && <div><Badge tone="violet">중복 의심</Badge></div>}
                    </td>
                    <td className="p-2 whitespace-nowrap">
                      <p className="font-bold">{it.exam}</p>
                      <p className="text-xs text-slate-500">{it.node}</p>
                    </td>
                    <td className="p-2 whitespace-nowrap text-xs text-slate-600">
                      <p>{refOf(it)}</p>
                      <p className="text-slate-400">{SOURCE_LABEL[it.source]}</p>
                    </td>
                    <td className="p-2 min-w-64">
                      <button className="text-left w-full" aria-expanded={open === it.id} onClick={() => setOpen(open === it.id ? null : it.id)}>
                        <span className={open === it.id ? '' : 'line-clamp-2'}>{it.body}</span>
                      </button>
                    </td>
                    <td className="p-2 text-right tabular-nums">{it.difficulty}</td>
                  </tr>
                  {open === it.id && (
                    <tr className="border-b border-slate-100 bg-slate-50">
                      <td />
                      <td colSpan={5} className="p-3 text-sm space-y-2">
                        {it.choices.length > 0 ? (
                          <ol className="list-decimal pl-5 space-y-0.5">
                            {it.choices.map((c, i) => (
                              <li key={i} className={it.answer === String(i + 1) ? 'font-bold text-emerald-700' : ''}>{c}</li>
                            ))}
                          </ol>
                        ) : (
                          <p>정답: <b>{it.answer || '없음'}</b></p>
                        )}
                        {it.explanation && <p className="text-slate-600">해설: {it.explanation}</p>}
                        <p className="text-xs text-slate-400">
                          내용을 고치려면 검수 대기로 되돌린 뒤 검수 화면에서 고칩니다.
                        </p>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button className={`${btnGhost} h-8 px-3`} disabled={offset === 0 || loading} onClick={() => setOffset(offset - PAGE)}>이전</button>
          <span>{pageNo} / {pages}</span>
          <button className={`${btnGhost} h-8 px-3`} disabled={pageNo >= pages || loading} onClick={() => setOffset(offset + PAGE)}>다음</button>
        </div>
      )}
    </Card>
  );
}
