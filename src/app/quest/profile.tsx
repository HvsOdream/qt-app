'use client';

// 프로필 단계: 이름·학과·학년·진로 고민 정도. 추천이 학과와 학년에 따라 달라지므로 먼저 묻는다.
import { useState } from 'react';
import {
  CLARITY_LABEL, DEPARTMENT_HINTS, DEPARTMENT_MAX, GRADES, NAME_MAX,
  type CareerClarity, type QuestProfile,
} from '@/lib/quest/types';
import { btnGhost, btnPrimary, inputCls, json, type Api } from './ui';

const CLARITIES = Object.keys(CLARITY_LABEL) as CareerClarity[];
const choiceCls = (on: boolean) =>
  `h-11 px-3 rounded-lg border text-sm font-bold transition ${
    on ? 'border-[#1B3F8B] bg-[#1B3F8B] text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
  }`;

export function ProfileForm({
  api, initial, onSaved, onCancel,
}: {
  api: Api;
  initial: QuestProfile | null;
  onSaved: (p: QuestProfile) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [department, setDepartment] = useState(initial?.department ?? '');
  const [grade, setGrade] = useState<number | null>(initial?.grade ?? null);
  const [clarity, setClarity] = useState<CareerClarity | null>(initial?.career_clarity ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const res = await api('/api/quest/profile', {
        method: 'PUT',
        body: JSON.stringify({ name, department, grade, career_clarity: clarity }),
      });
      onSaved((await json<{ profile: QuestProfile }>(res)).profile);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm bg-white rounded-2xl shadow-sm p-5 space-y-5" noValidate>
        <div className="space-y-1">
          <p className="text-sm font-bold text-[#1B3F8B]">{initial ? '내 정보' : '시작하기 1 / 3'}</p>
          <h1 className="text-xl font-extrabold break-keep">{initial ? '내 정보 고치기' : '먼저 나를 알려 주세요'}</h1>
          <p className="text-sm text-slate-500 break-keep">학과와 학년에 맞춰 진로 선택지와 추천이 달라집니다.</p>
        </div>

        <label className="block text-sm font-bold space-y-1">
          <span>이름</span>
          <input
            value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} autoComplete="name"
            className={`${inputCls} w-full font-normal`}
          />
        </label>

        <label className="block text-sm font-bold space-y-1">
          <span>학과</span>
          <input
            value={department} onChange={(e) => setDepartment(e.target.value)} maxLength={DEPARTMENT_MAX}
            list="quest-departments" className={`${inputCls} w-full font-normal`}
          />
          <datalist id="quest-departments">
            {DEPARTMENT_HINTS.map((d) => <option key={d} value={d} />)}
          </datalist>
        </label>

        <fieldset className="space-y-1">
          <legend className="text-sm font-bold">학년</legend>
          <div className="grid grid-cols-4 gap-2">
            {GRADES.map((g) => (
              <button key={g} type="button" aria-pressed={grade === g} onClick={() => setGrade(g)} className={choiceCls(grade === g)}>
                {g}학년
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-1">
          <legend className="text-sm font-bold">졸업 후 진로, 지금 어디쯤인가요?</legend>
          <div className="grid gap-2">
            {CLARITIES.map((c) => (
              <button key={c} type="button" aria-pressed={clarity === c} onClick={() => setClarity(c)} className={`${choiceCls(clarity === c)} text-left`}>
                {CLARITY_LABEL[c]}
              </button>
            ))}
          </div>
        </fieldset>

        {error && <p role="alert" className="text-sm text-rose-600 break-keep">{error}</p>}
        <div className="flex gap-2">
          {onCancel && <button type="button" onClick={onCancel} className={`${btnGhost} flex-1`}>취소</button>}
          <button type="submit" disabled={busy} className={`${btnPrimary} flex-1`}>
            {busy ? '저장하는 중…' : initial ? '저장' : '다음'}
          </button>
        </div>
      </form>
    </div>
  );
}
