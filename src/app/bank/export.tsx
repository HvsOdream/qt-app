'use client';

import { useState } from 'react';
import type { BankStats } from '@/lib/bank/stats';
import { Card, Empty, btnPrimary, download, inputCls, type Api } from './ui';

export function ExportTab({ api, stats }: { api: Api; stats: BankStats }) {
  const [exam, setExam] = useState('');
  const [scope, setScope] = useState<'approved' | 'all'>('approved');
  const [format, setFormat] = useState<'json' | 'csv'>('json');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const ex = stats.exams.find((e) => e.exam === exam);
  const counts = ex ? ex.counts : stats.counts;
  const count = scope === 'approved' ? counts.approved : counts.approved + counts.pending + counts.held;

  const run = async () => {
    setBusy(true);
    setError('');
    setDone('');
    try {
      const p = new URLSearchParams({ format, scope });
      if (exam) p.set('exam', exam);
      const res = await api(`/api/bank/export?${p}`);
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || '내보내지 못했습니다');
      const name = `questai_${exam || '전체'}_${new Date().toISOString().slice(0, 10)}.${format}`;
      download(await res.blob(), name);
      setDone(`${res.headers.get('x-question-count') || count}문항을 ${name} 파일로 내려받았습니다.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (stats.total === 0) return <Card><Empty>내보낼 문항이 없습니다.</Empty></Card>;

  return (
    <Card
      title="QuestAI로 내보내기"
      desc="QuestAI questions 표의 열 이름에 맞춘 파일입니다. 시험이 분야(domain), 과목이 노드가 됩니다."
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <label>
          <span className="text-xs font-bold text-slate-500">시험</span>
          <select className={`${inputCls} mt-1 w-full`} value={exam} onChange={(e) => setExam(e.target.value)}>
            <option value="">모든 시험</option>
            {stats.exams.map((e) => <option key={e.exam} value={e.exam}>{e.exam}</option>)}
          </select>
        </label>
        <label>
          <span className="text-xs font-bold text-slate-500">범위</span>
          <select className={`${inputCls} mt-1 w-full`} value={scope} onChange={(e) => setScope(e.target.value as 'approved' | 'all')}>
            <option value="approved">승인한 문항만 (권장)</option>
            <option value="all">폐기를 뺀 전체 (검수 전 포함)</option>
          </select>
        </label>
        <label>
          <span className="text-xs font-bold text-slate-500">파일 형식</span>
          <select className={`${inputCls} mt-1 w-full`} value={format} onChange={(e) => setFormat(e.target.value as 'json' | 'csv')}>
            <option value="json">JSON (QuestAI 이관용)</option>
            <option value="csv">CSV (엑셀 확인용)</option>
          </select>
        </label>
      </div>
      <p className="text-sm">
        내보낼 문항 <b>{count.toLocaleString()}개</b>
        {scope === 'all' && <span className="text-amber-700"> · 검수하지 않은 문항은 reviewed=false로 표시됩니다.</span>}
        {format === 'csv' && <span className="text-slate-500"> · CSV는 엑셀 보안을 위해 =, +, -, @로 시작하는 칸 앞에 작은따옴표를 붙입니다. 이관에는 JSON을 쓰세요.</span>}
      </p>
      {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
      {done && <p role="status" className="text-sm text-emerald-700">{done}</p>}
      <button className={btnPrimary} disabled={busy || count === 0} onClick={run}>{busy ? '만드는 중…' : '내려받기'}</button>
    </Card>
  );
}
