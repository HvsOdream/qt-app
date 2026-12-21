'use client';

// AI 맞춤 계획: 학과·학년·목적에 맞춘 첫 3걸음과 걸음마다의 이유.
// 처음 만들 때만 AI를 부르고, 그 뒤에는 저장된 계획을 보여 준다.
import { useEffect, useState } from 'react';
import type { QuestPlan } from '@/lib/quest/plan';
import { btnGhost, btnPrimary, json, type Api } from './ui';

type State = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; plan: QuestPlan };

export function usePlan(api: Api, basisKey: string) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    api('/api/quest/plan', { method: 'POST' })
      .then((res) => json<{ plan: QuestPlan }>(res))
      .then((d) => { if (alive) setState({ status: 'ready', plan: d.plan }); })
      .catch((e: Error) => { if (alive) setState({ status: 'error', message: e.message }); });
    return () => { alive = false; };
  }, [api, basisKey, attempt]);
  return { state, retry: () => { setState({ status: 'loading' }); setAttempt((n) => n + 1); } };
}

export function PlanSteps({ state, retry, onOpenCert }: { state: State; retry: () => void; onOpenCert?: (certId: string) => void }) {
  if (state.status === 'loading') {
    return <p role="status" className="text-sm text-slate-500 break-keep">학내 AI가 나에게 맞는 계획을 쓰고 있어요…</p>;
  }
  if (state.status === 'error') {
    return (
      <div className="space-y-2">
        <p role="alert" className="text-sm text-rose-600 break-keep">계획을 불러오지 못했어요. {state.message}</p>
        <button onClick={retry} className={btnGhost}>다시 시도</button>
      </div>
    );
  }
  return (
    <ol className="space-y-4">
      {state.plan.steps.map((s, i) => (
        <li key={`${s.kind}-${i}`} className="flex gap-3">
          <span className="w-7 h-7 shrink-0 rounded-full bg-[#1B3F8B] text-white text-sm font-bold flex items-center justify-center">{i + 1}</span>
          <div className="space-y-1 min-w-0">
            <p className="font-bold break-keep">{s.title}</p>
            <p className="text-sm text-slate-500 break-keep">{s.detail}</p>
            <p className="text-sm break-keep rounded-lg bg-slate-100 px-3 py-2">
              <span className="font-bold text-[#1B3F8B]">왜 나에게? </span>{s.reason}
            </p>
            {onOpenCert && s.cert_id === 'aice-basic' && (
              <button onClick={() => onOpenCert('aice-basic')} className={btnPrimary}>분석 실습 시작</button>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

// 시작하기 3 / 3: 목적을 정한 직후 한 번 보여 주는 화면
export function PlanIntro({ name, state, retry, onDone }: { name: string; state: State; retry: () => void; onDone: () => void }) {
  return (
    <div className="min-h-screen bg-slate-50 p-4">
      <div className="max-w-lg mx-auto bg-white rounded-2xl shadow-sm p-5 space-y-5">
        <div className="space-y-1">
          <p className="text-sm font-bold text-[#1B3F8B]">시작하기 3 / 3</p>
          <h1 className="text-xl font-extrabold break-keep">{name} 님의 첫 계획 3걸음</h1>
          <p className="text-sm text-slate-500 break-keep">학과, 학년, 목적에 맞춰 골랐습니다. 목적을 바꾸면 계획도 다시 만듭니다.</p>
        </div>
        <PlanSteps state={state} retry={retry} />
        <button onClick={onDone} disabled={state.status === 'loading'} className={`${btnPrimary} w-full`}>이 계획으로 시작</button>
      </div>
    </div>
  );
}
