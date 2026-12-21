'use client';

// 홈의 교수자 메뉴: 기존 교수자 화면으로 가는 길과, 학생 비밀번호 재설정
import { useState } from 'react';
import Link from 'next/link';
import { btnGhost, btnPrimary, inputCls, json, type Api } from './ui';

export function TeacherTools({ api }: { api: Api }) {
  const [studentNo, setStudentNo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [made, setMade] = useState<{ student_no: string; password: string } | null>(null);

  async function reset(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(''); setMade(null);
    setBusy(true);
    try {
      const res = await api('/api/quest/teacher/reset-password', { method: 'POST', body: JSON.stringify({ student_no: studentNo }) });
      setMade(await json(res));
      setStudentNo('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bg-white rounded-2xl shadow-sm p-5 space-y-4">
      <h2 className="font-extrabold">교수자 메뉴</h2>
      <div className="flex gap-2">
        <Link href="/teacher" className={`${btnGhost} flex-1 flex items-center justify-center`}>과정·참여 코드</Link>
        <Link href="/bank" className={`${btnGhost} flex-1 flex items-center justify-center`}>문제 은행</Link>
      </div>

      <form onSubmit={reset} className="space-y-2" noValidate>
        <label className="block text-sm font-bold space-y-1">
          <span>학생 비밀번호 재설정 <span className="font-normal text-slate-500">(내 과정 학생의 학번)</span></span>
          <div className="flex gap-2">
            <input
              value={studentNo} onChange={(e) => setStudentNo(e.target.value)} inputMode="numeric" maxLength={14}
              className={`${inputCls} flex-1 min-w-0 font-normal`}
            />
            <button type="submit" disabled={busy || !studentNo.trim()} className={btnPrimary}>{busy ? '바꾸는 중…' : '재설정'}</button>
          </div>
        </label>
        {error && <p role="alert" className="text-sm text-rose-600 break-keep">{error}</p>}
        {made && (
          <p role="status" className="text-sm break-keep rounded-lg bg-emerald-50 text-emerald-800 p-3">
            학번 {made.student_no}의 임시 비밀번호는 <strong className="font-mono text-base">{made.password}</strong> 입니다.
            지금만 보이니 학생에게 바로 알려 주세요.
          </p>
        )}
      </form>
    </section>
  );
}
