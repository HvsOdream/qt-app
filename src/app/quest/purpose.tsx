'use client';

// 진로 목적 단계: 학과에 맞춘 진로 선택지에서 고르거나 직접 적고, 목적 한 줄과 이유를 정한다.
// 아직 못 정한 학생은 "아직 모르겠어요"로 넘어갈 수 있다.
import { useEffect, useState } from 'react';
import { statementOf, type Career } from '@/lib/quest/careers';
import {
  CAREER_NAME_MAX, REASON_MAX, STATEMENT_MAX, type QuestProfile, type QuestPurpose,
} from '@/lib/quest/types';
import { btnGhost, btnPrimary, inputCls, json, type Api } from './ui';

export function PurposeForm({
  api, profile, initial, onSaved, onCancel,
}: {
  api: Api;
  profile: QuestProfile;
  initial: QuestPurpose | null;
  onSaved: (p: QuestPurpose) => void;
  onCancel?: () => void;
}) {
  const [careers, setCareers] = useState<Career[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [careerId, setCareerId] = useState<string | null>(initial?.career_id ?? null);
  const [custom, setCustom] = useState(initial && !initial.career_id ? initial.career_name ?? '' : '');
  const [statement, setStatement] = useState(initial?.statement ?? '');
  // 목적 한 줄을 직접 고쳤으면, 진로를 바꿔도 덮어쓰지 않는다
  const [edited, setEdited] = useState(!!initial?.statement);
  const [reason, setReason] = useState(initial?.reason ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    api('/api/quest/careers')
      .then((res) => json<{ careers: Career[] }>(res))
      .then((d) => { if (alive) setCareers(d.careers); })
      .catch((e: Error) => { if (alive) { setCareers([]); setLoadError(e.message); } });
    return () => { alive = false; };
  }, [api]);

  const picked = careers?.find((c) => c.id === careerId) ?? null;
  const careerName = picked ? picked.short : custom.trim();

  function pick(c: Career) {
    setCareerId(c.id); setCustom(''); setError('');
    if (!edited) setStatement(statementOf(c.short));
  }
  function typeCustom(v: string) {
    setCustom(v); setCareerId(null); setError('');
    if (!edited) setStatement(v.trim() ? statementOf(v.trim()) : '');
  }

  async function save(body: Record<string, unknown>) {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const res = await api('/api/quest/purpose', { method: 'PUT', body: JSON.stringify(body) });
      onSaved((await json<{ purpose: QuestPurpose }>(res)).purpose);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!careerName) { setError('진로를 고르거나 직접 적어 주세요'); return; }
    save({ career_id: careerId, career_name: careerName, statement, reason });
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4">
      <form onSubmit={submit} className="max-w-lg mx-auto bg-white rounded-2xl shadow-sm p-5 space-y-5" noValidate>
        <div className="space-y-1">
          <p className="text-sm font-bold text-[#1B3F8B]">{initial ? '내 목적' : '시작하기 2 / 3'}</p>
          <h1 className="text-xl font-extrabold break-keep">{profile.name} 님, 졸업 후 어떤 일을 하고 싶나요?</h1>
          <p className="text-sm text-slate-500 break-keep">
            {profile.department} {profile.grade}학년에 맞춘 선택지입니다. 나중에 언제든 바꿀 수 있어요.
          </p>
        </div>

        {careers === null && <p className="text-sm text-slate-500">선택지를 불러오는 중…</p>}
        {loadError && <p role="alert" className="text-sm text-rose-600 break-keep">선택지를 불러오지 못했어요. 아래에 직접 적어 주세요.</p>}
        {careers !== null && careers.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-bold">진로 고르기</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {careers.map((c) => {
                const on = careerId === c.id;
                return (
                  <button
                    key={c.id} type="button" aria-pressed={on} onClick={() => pick(c)}
                    className={`text-left rounded-lg border p-3 transition ${on ? 'border-[#1B3F8B] bg-[#1B3F8B]/5 ring-2 ring-[#1B3F8B]/30' : 'border-slate-300 hover:bg-slate-50'}`}
                  >
                    <span className="block text-sm font-bold break-keep">{c.name}</span>
                    <span className="block text-xs text-slate-500 break-keep mt-1">{c.desc}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        {careers !== null && (
          <label className="block text-sm font-bold space-y-1">
            <span>{careers.length > 0 ? '여기에 없으면 직접 적기' : '하고 싶은 일 적기'}</span>
            <input
              value={custom} onChange={(e) => typeCustom(e.target.value)} maxLength={CAREER_NAME_MAX}
              placeholder="예: 응급실 간호사" className={`${inputCls} w-full font-normal`}
            />
            {careers.length === 0 && !loadError && (
              <span className="block font-normal text-slate-500 break-keep">이 학과의 진로 선택지는 준비 중이에요.</span>
            )}
          </label>
        )}

        {careerName && (
          <>
            <label className="block text-sm font-bold space-y-1">
              <span>내 목적 한 줄</span>
              <input
                value={statement} onChange={(e) => { setStatement(e.target.value); setEdited(true); }}
                maxLength={STATEMENT_MAX} className={`${inputCls} w-full font-normal`}
              />
            </label>
            <label className="block text-sm font-bold space-y-1">
              <span>하고 싶은 이유 <span className="font-normal text-slate-500">(안 적어도 돼요)</span></span>
              <textarea
                value={reason} onChange={(e) => setReason(e.target.value)} maxLength={REASON_MAX} rows={3}
                className={`${inputCls} w-full h-auto py-2 font-normal`}
              />
            </label>
          </>
        )}

        {error && <p role="alert" className="text-sm text-rose-600 break-keep">{error}</p>}
        <div className="space-y-2">
          <div className="flex gap-2">
            {onCancel && <button type="button" onClick={onCancel} className={`${btnGhost} flex-1`}>취소</button>}
            <button type="submit" disabled={busy || careers === null} className={`${btnPrimary} flex-1`}>
              {busy ? '저장하는 중…' : initial ? '저장' : '이 목적으로 시작'}
            </button>
          </div>
          {!initial?.undecided && (
            <button type="button" disabled={busy} onClick={() => save({ undecided: true })} className={`${btnGhost} w-full`}>
              아직 모르겠어요
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
