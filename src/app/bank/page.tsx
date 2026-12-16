'use client';

// 자격증 기출 문제 통합 은행 — 현황 / 가져오기 / 검수 / 전체 문항 / 내보내기 (PC 웹)
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { BankStats } from '@/lib/bank/stats';
import { Dashboard } from './dashboard';
import { ImportTab } from './import';
import { ReviewTab } from './review';
import { ItemsTab } from './items';
import { ExportTab } from './export';
import { json } from './ui';

type Tab = 'dashboard' | 'import' | 'review' | 'items' | 'export';
const NAV: { key: Tab; label: string; desc: string }[] = [
  { key: 'dashboard', label: '현황', desc: '시험별·과목별로 검수한 문항이 목표까지 얼마나 찼는지 봅니다' },
  { key: 'import', label: '가져오기', desc: '기출 파일과 기존 앱 데이터를 한곳으로 모읍니다. 같은 문항은 자동으로 걸러집니다' },
  { key: 'review', label: '검수', desc: '한 문항씩 확인하고 승인합니다. 확인이 필요한 문항이 먼저 나옵니다' },
  { key: 'items', label: '전체 문항', desc: '모은 문항을 찾아보고 여러 개를 한꺼번에 처리합니다' },
  { key: 'export', label: '내보내기', desc: '승인한 문항을 QuestAI 형식 파일로 내려받습니다' },
];

export default function BankPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!supabase);
  const [gate, setGate] = useState<'checking' | 'ok' | 'login' | 'denied' | 'error'>('checking');
  const [gateMsg, setGateMsg] = useState('');
  const [tab, setTab] = useState<Tab>('dashboard');
  const [stats, setStats] = useState<BankStats | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => subscription.unsubscribe();
  }, []);

  const token = session?.access_token || '';
  const api = useCallback(
    (path: string, init?: RequestInit) =>
      fetch(path, {
        ...init,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      }),
    [token],
  );

  type Loaded = { stats: BankStats } | { gate: 'login' | 'denied' | 'error'; msg: string };
  const fetchStats = useCallback(async (): Promise<Loaded> => {
    try {
      return { stats: await json<BankStats>(await api('/api/bank/stats')) };
    } catch (e) {
      const err = e as Error & { status?: number };
      return { gate: err.status === 401 ? 'login' : err.status === 403 ? 'denied' : 'error', msg: err.message };
    }
  }, [api]);
  const apply = useCallback((r: Loaded) => {
    if ('stats' in r) { setStats(r.stats); setGate('ok'); }
    else { setGate(r.gate); setGateMsg(r.msg); }
  }, []);
  const loadStats = useCallback(() => { fetchStats().then(apply); }, [fetchStats, apply]);
  useEffect(() => { if (ready) fetchStats().then(apply); }, [ready, fetchStats, apply]);

  const exams = useMemo(() => (stats?.exams || []).map((e) => e.exam), [stats]);
  const nodesByExam = useMemo(
    () => Object.fromEntries((stats?.exams || []).map((e) => [e.exam, e.nodes.map((n) => n.node)])),
    [stats],
  );
  const changed = useCallback((msg?: string) => { if (msg) setNotice(msg); loadStats(); }, [loadStats]);
  const refresh = useCallback(() => { loadStats(); }, [loadStats]);

  if (gate !== 'ok' || !stats) {
    const text = {
      checking: '불러오는 중…',
      login: '교수자 계정으로 로그인한 뒤 이용할 수 있습니다.',
      denied: `${session?.user.email || '이'} 계정은 교수자로 등록되어 있지 않습니다.`,
      error: gateMsg || '문제가 생겼습니다.',
      ok: '불러오는 중…',
    }[gate];
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl p-8 w-[26rem] shadow-sm text-center space-y-3">
          <p className="text-[#1B3F8B] font-black text-xl">Bloom<span className="text-amber-500">Lens</span></p>
          <p className="font-bold">자격증 문제 은행</p>
          <p className="text-sm text-slate-500 break-keep">{text}</p>
          {(gate === 'login' || gate === 'denied') && (
            <Link href="/" className="inline-block bg-[#1B3F8B] text-white text-sm font-bold rounded-xl px-5 py-2.5">
              {gate === 'denied' ? '학습 화면으로' : '로그인하러 가기'}
            </Link>
          )}
          {gate === 'error' && (
            <button onClick={() => { setGate('checking'); loadStats(); }} className="bg-[#1B3F8B] text-white text-sm font-bold rounded-xl px-5 py-2.5">
              다시 시도
            </button>
          )}
        </div>
      </div>
    );
  }

  const cur = NAV.find((n) => n.key === tab)!;
  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex">
      <aside className="w-56 shrink-0 bg-[#1B3F8B] text-white px-3.5 py-6 flex flex-col gap-1.5 sticky top-0 h-screen">
        <p className="px-2 text-lg font-extrabold">BloomLens</p>
        <p className="px-2 pb-4 text-xs opacity-75">자격증 문제 은행</p>
        <nav className="flex flex-col gap-1.5" aria-label="문제 은행 메뉴">
          {NAV.map((n) => (
            <button
              key={n.key}
              onClick={() => { setTab(n.key); setNotice(''); }}
              aria-current={tab === n.key ? 'page' : undefined}
              className={`h-10 px-3 rounded-lg text-left text-sm transition flex items-center justify-between ${
                tab === n.key ? 'bg-white/15 font-bold' : 'opacity-80 hover:opacity-100'
              }`}
            >
              {n.label}
              {n.key === 'review' && stats.counts.pending > 0 && (
                <span className="rounded-full bg-amber-400 text-[#1B3F8B] text-xs font-extrabold px-2 py-0.5">
                  {stats.counts.pending.toLocaleString()}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="mt-auto px-2 text-xs opacity-80 leading-relaxed break-all">
          {session?.user.email || '개발 모드 (로그인 없음)'}
          <br />
          <Link href="/teacher" className="underline">교수자 화면</Link>
          {' · '}
          <Link href="/" className="underline">학습 화면</Link>
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-8 space-y-4">
        <div>
          <h1 className="text-2xl font-extrabold">{cur.label}</h1>
          <p className="text-sm text-slate-500 mt-1">{cur.desc}</p>
        </div>
        {notice && (
          <div role="status" className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm rounded-xl px-4 py-3 flex justify-between gap-4">
            <span>{notice}</span>
            <button className="font-bold" onClick={() => setNotice('')} aria-label="알림 닫기">닫기</button>
          </div>
        )}
        {tab === 'dashboard' && <Dashboard stats={stats} go={setTab} />}
        {tab === 'import' && <ImportTab api={api} exams={exams} onChanged={changed} />}
        {tab === 'review' && <ReviewTab api={api} exams={exams} nodesByExam={nodesByExam} onChanged={refresh} />}
        {tab === 'items' && <ItemsTab api={api} exams={exams} nodesByExam={nodesByExam} onChanged={changed} />}
        {tab === 'export' && <ExportTab api={api} stats={stats} />}
      </main>
    </div>
  );
}
