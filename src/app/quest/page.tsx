'use client';

// QuestAI 입구: 로그인 → 프로필 → 홈. 기능을 하나씩 붙여 가는 뼈대다.
import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { CLARITY_LABEL, type QuestProfile, type QuestPurpose, type QuestRole } from '@/lib/quest/types';
import { LoginScreen } from './login';
import { ProfileForm } from './profile';
import { PurposeForm } from './purpose';
import { AicePractice } from './aice';
import { PlanIntro, PlanSteps, usePlan } from './plan';
import { TeacherTools } from './teacher-tools';
import { btnGhost, btnPrimary, json, type Api } from './ui';

interface Me {
  user: { id: string; email: string | null; studentNo: string | null };
  role: QuestRole;
  profile: QuestProfile | null;
  purpose: QuestPurpose | null;
  devMode: boolean;
}
type Gate = 'checking' | 'login' | 'ready' | 'error';

// 앞으로 붙일 기능. 만들어지는 대로 홈에서 열린다.
const COMING = [
  { title: '스킬트리', desc: '해 온 일이 스킬과 업적으로 쌓입니다.' },
  { title: '컴퓨터활용능력 2급 필기', desc: '기출 문제를 짧은 퀘스트로 공부합니다.' },
];

function Center({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-sm p-6 text-center space-y-3">{children}</div>
    </div>
  );
}

export default function QuestPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionReady, setSessionReady] = useState(!supabase);
  const [gate, setGate] = useState<Gate>('checking');
  const [me, setMe] = useState<Me | null>(null);
  const [editing, setEditing] = useState<'profile' | 'purpose' | null>(null);
  const [message, setMessage] = useState('');
  const [intro, setIntro] = useState(false); // 목적을 정한 직후 계획 화면을 한 번 보여 준다

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setSessionReady(true); });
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

  type Loaded = { me: Me } | { gate: 'login' | 'error'; message: string };
  const fetchMe = useCallback(async (): Promise<Loaded> => {
    try {
      return { me: await json<Me>(await api('/api/quest/me')) };
    } catch (e) {
      const err = e as Error & { status?: number };
      return { gate: err.status === 401 ? 'login' : 'error', message: err.message };
    }
  }, [api]);
  const apply = useCallback((r: Loaded) => {
    if ('me' in r) { setMe(r.me); setGate('ready'); }
    else { setMe(null); setGate(r.gate); setMessage(r.message); }
  }, []);
  useEffect(() => { if (sessionReady) fetchMe().then(apply); }, [sessionReady, fetchMe, apply]);

  async function logout() {
    await supabase?.auth.signOut();
    setEditing(null);
  }

  if (gate === 'checking') return <Center><p className="text-sm text-slate-500">불러오는 중…</p></Center>;

  if (gate === 'login') {
    if (!supabase) {
      return (
        <Center>
          <p className="font-bold">로그인 설정이 아직 없습니다</p>
          <p className="text-sm text-slate-500 break-keep">Supabase 환경변수를 넣거나, 개발 모드(QUEST_DEV_MODE=1)로 실행해 주세요.</p>
        </Center>
      );
    }
    return <LoginScreen />;
  }

  if (gate === 'error' || !me) {
    return (
      <Center>
        <p className="font-bold">화면을 불러오지 못했어요</p>
        <p className="text-sm text-slate-500 break-keep">{message}</p>
        <button onClick={() => { setGate('checking'); fetchMe().then(apply); }} className={`${btnPrimary} w-full`}>다시 시도</button>
        {session && <button onClick={logout} className={`${btnGhost} w-full`}>로그아웃</button>}
      </Center>
    );
  }

  if (!me.profile || editing === 'profile') {
    return (
      <ProfileForm
        api={api}
        initial={me.profile}
        onSaved={(profile) => { setMe({ ...me, profile }); setEditing(null); }}
        onCancel={me.profile ? () => setEditing(null) : undefined}
      />
    );
  }

  if (!me.purpose || editing === 'purpose') {
    return (
      <PurposeForm
        api={api}
        profile={me.profile}
        initial={me.purpose}
        onSaved={(purpose) => { setMe({ ...me, purpose }); setEditing(null); setIntro(true); }}
        onCancel={me.purpose ? () => setEditing(null) : undefined}
      />
    );
  }

  return (
    <Home
      me={me} profile={me.profile} purpose={me.purpose} api={api}
      intro={intro} onIntroDone={() => setIntro(false)}
      onEdit={setEditing} onLogout={logout}
    />
  );
}

function Home({
  me, profile: p, purpose, api, intro, onIntroDone, onEdit, onLogout,
}: {
  me: Me; profile: QuestProfile; purpose: QuestPurpose; api: Api;
  intro: boolean; onIntroDone: () => void;
  onEdit: (what: 'profile' | 'purpose') => void; onLogout: () => void;
}) {
  // 학과·학년·목적이 바뀌면 계획을 다시 받는다
  const plan = usePlan(api, `${p.department}|${p.grade}|${purpose.updated_at}`);
  const [view, setView] = useState<'home' | 'aice'>('home');
  if (view === 'aice') return <AicePractice api={api} onBack={() => setView('home')} />;
  if (intro) return <PlanIntro name={p.name} state={plan.state} retry={plan.retry} onDone={onIntroDone} />;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between">
          <p className="text-lg font-black text-[#1B3F8B]">QuestAI</p>
          {me.devMode
            ? <span className="text-xs text-slate-500">개발 모드 (로그인 없음)</span>
            : <button onClick={onLogout} className="text-sm text-slate-600 underline">로그아웃</button>}
        </div>
      </header>

      <main className="max-w-lg mx-auto p-4 space-y-4">
        <section className="bg-[#1B3F8B] text-white rounded-2xl shadow-sm p-5 space-y-3">
          <p className="text-sm opacity-80">{p.name} 님의 목적</p>
          {purpose.undecided ? (
            <>
              <h1 className="text-xl font-extrabold break-keep">아직 찾는 중이에요</h1>
              <p className="text-sm opacity-90 break-keep">괜찮아요. 정해지면 언제든 여기에 적을 수 있어요. 진로 탐색 카드도 곧 열립니다.</p>
            </>
          ) : (
            <>
              <h1 className="text-xl font-extrabold break-keep">{purpose.statement}</h1>
              {purpose.reason && <p className="text-sm opacity-90 break-keep">“{purpose.reason}”</p>}
            </>
          )}
          <button onClick={() => onEdit('purpose')} className="h-11 px-4 rounded-lg bg-white text-[#1B3F8B] text-sm font-bold hover:bg-slate-100 transition">
            {purpose.undecided ? '목적 정하기' : '목적 바꾸기'}
          </button>
        </section>

        <section className="bg-white rounded-2xl shadow-sm p-5 space-y-4">
          <h2 className="font-extrabold">학내 AI가 고른 내 계획</h2>
          <PlanSteps state={plan.state} retry={plan.retry} onOpenCert={() => setView('aice')} />
        </section>

        <section className="bg-white rounded-2xl shadow-sm p-5 space-y-3">
          <h2 className="font-extrabold">연계 학습</h2>
          <p className="text-sm font-bold">AICE Basic 실습</p>
          <p className="text-sm text-slate-500 break-keep">코딩 없이 데이터를 직접 살펴보며 분석과 전처리 유형 10가지를 익히고, 모델 결과를 읽는 유형 5가지로 이어집니다.</p>
          <button onClick={() => setView('aice')} className={btnGhost}>실습 열기</button>
        </section>

        <section className="bg-white rounded-2xl shadow-sm p-5 space-y-3">
          <h2 className="font-extrabold">내 정보</h2>
          <dl className="text-sm space-y-1">
            <div className="flex gap-2"><dt className="w-20 shrink-0 text-slate-500">학과·학년</dt><dd>{p.department} {p.grade}학년</dd></div>
            <div className="flex gap-2"><dt className="w-20 shrink-0 text-slate-500">진로</dt><dd>{CLARITY_LABEL[p.career_clarity]}</dd></div>
            {me.user.studentNo && <div className="flex gap-2"><dt className="w-20 shrink-0 text-slate-500">학번</dt><dd>{me.user.studentNo}</dd></div>}
            {me.user.email && <div className="flex gap-2"><dt className="w-20 shrink-0 text-slate-500">계정</dt><dd className="break-all">{me.user.email}</dd></div>}
          </dl>
          <button onClick={() => onEdit('profile')} className={btnGhost}>내 정보 고치기</button>
        </section>

        {me.role === 'teacher' && <TeacherTools api={api} />}

        <section className="bg-white rounded-2xl shadow-sm p-5 space-y-3">
          <h2 className="font-extrabold">곧 열리는 단계</h2>
          <ol className="space-y-3">
            {COMING.map((c, i) => (
              <li key={c.title} className="flex gap-3">
                <span className="w-6 h-6 shrink-0 rounded-full bg-slate-200 text-slate-600 text-xs font-bold flex items-center justify-center">{i + 1}</span>
                <div>
                  <p className="text-sm font-bold">{c.title} <span className="font-normal text-slate-500">· 준비 중</span></p>
                  <p className="text-sm text-slate-500 break-keep">{c.desc}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </div>
  );
}
