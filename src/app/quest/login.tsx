'use client';

// QuestAI 시작 화면.
// 학생: 처음에는 참여 코드 + 학번 + 비밀번호로 가입하고, 다음부터는 학번 + 비밀번호로 로그인한다.
// 교수자: 기존 이메일 계정(이메일+비밀번호, Google)으로 로그인한다.
import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { PASSWORD_MIN, cleanStudentNo, studentEmail } from '@/lib/quest/account';
import { btnGhost, btnPrimary, inputCls, json } from './ui';

type Mode = 'login' | 'join' | 'teacher' | 'reset';

// 로그인을 마치면 /quest로 돌아오도록 표시해 둔다 (/auth/callback이 읽는다)
function rememberReturn() {
  document.cookie = 'qt_next=/quest; path=/; max-age=900; samesite=lax';
}

// Supabase가 영어로 주는 오류를 읽을 수 있는 말로 바꾼다
function explain(message: string, student: boolean): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return student ? '학번이나 비밀번호가 맞지 않아요' : '이메일이나 비밀번호가 맞지 않아요';
  if (m.includes('email not confirmed')) return '가입할 때 받은 메일의 확인 링크를 먼저 눌러 주세요';
  if (m.includes('rate limit')) return '요청이 많아 잠시 막혔어요. 조금 뒤에 다시 시도해 주세요';
  if (m.includes('fetch') || m.includes('network')) return '서버에 연결하지 못했어요';
  return '문제가 생겼어요. 잠시 뒤 다시 시도해 주세요';
}

export function LoginScreen() {
  const [mode, setMode] = useState<Mode>('login');
  const [code, setCode] = useState('');
  const [studentNo, setStudentNo] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const change = (m: Mode) => { setMode(m); setError(''); setInfo(''); setPassword(''); };
  const student = mode === 'login' || mode === 'join';

  async function studentLogin(no: string) {
    const { error } = await supabase.auth.signInWithPassword({ email: studentEmail(no), password });
    if (error) setError(explain(error.message, true));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(''); setInfo('');
    const no = cleanStudentNo(studentNo);
    if (mode === 'join' && !code.trim()) { setError('참여 코드를 입력해 주세요'); return; }
    if (student && !no) { setError('학번을 입력해 주세요'); return; }
    if (!student && !email.trim()) { setError('이메일을 입력해 주세요'); return; }
    if (mode !== 'reset' && !password) { setError('비밀번호를 입력해 주세요'); return; }
    setBusy(true);
    try {
      if (mode === 'login') {
        await studentLogin(no);
      } else if (mode === 'join') {
        await json(await fetch('/api/quest/join', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, student_no: no, password }),
        }));
        await studentLogin(no);
      } else if (mode === 'teacher') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) setError(explain(error.message, false));
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/auth/reset-password`,
        });
        if (error) setError(explain(error.message, false));
        else setInfo('비밀번호를 다시 정하는 링크를 메일로 보냈어요.');
      }
    } catch (err) {
      // 가입 API가 알려 준 이유는 그대로 보여 주고, 연결 실패는 따로 말한다
      const known = (err as { status?: number }).status;
      setError(known ? (err as Error).message : '서버에 연결하지 못했어요');
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setError('');
    rememberReturn();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) setError(explain(error.message, false));
  }

  const submitLabel = { login: '로그인', join: '시작하기', teacher: '교수자 로그인', reset: '재설정 링크 받기' }[mode];
  const field = `${inputCls} w-full font-normal`;

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-5">
        <div className="text-center space-y-2">
          <p className="text-2xl font-black text-[#1B3F8B]">QuestAI</p>
          <h1 className="text-lg font-bold break-keep">졸업 후의 나를 정하고, 오늘 할 일 하나부터</h1>
          <p className="text-sm text-slate-500 break-keep">
            진로 목적을 정하면 학내 AI가 다음에 할 일을 추천하고, 해 온 일이 스킬트리에 쌓입니다.
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-sm p-5 space-y-4">
          {student ? (
            <div className="grid grid-cols-2 rounded-lg border border-slate-300 overflow-hidden text-sm" role="tablist">
              {(['login', 'join'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => change(m)}
                  className={`h-10 font-bold transition ${mode === m ? 'bg-[#1B3F8B] text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
                >
                  {m === 'login' ? '로그인' : '처음이에요'}
                </button>
              ))}
            </div>
          ) : (
            <p className="font-extrabold">{mode === 'teacher' ? '교수자 로그인' : '교수자 비밀번호 재설정'}</p>
          )}

          <form onSubmit={submit} className="space-y-3" noValidate>
            {mode === 'join' && (
              <label className="block text-sm font-bold space-y-1">
                <span>참여 코드 <span className="font-normal text-slate-500">(교수님께 받은 6자리)</span></span>
                <input
                  value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={12}
                  autoCapitalize="characters" autoComplete="off" className={`${field} tracking-widest`}
                />
              </label>
            )}
            {student && (
              <label className="block text-sm font-bold space-y-1">
                <span>학번</span>
                <input
                  value={studentNo} onChange={(e) => setStudentNo(e.target.value)} maxLength={14}
                  inputMode="numeric" autoComplete="username" className={field}
                />
              </label>
            )}
            {mode === 'reset' && (
              <p className="text-sm text-slate-600 break-keep">가입한 이메일을 적으면 비밀번호를 다시 정하는 링크를 보내 드려요.</p>
            )}
            {!student && (
              <label className="block text-sm font-bold space-y-1">
                <span>이메일</span>
                <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
              </label>
            )}
            {mode !== 'reset' && (
              <label className="block text-sm font-bold space-y-1">
                <span>
                  비밀번호
                  {mode === 'join' && <span className="font-normal text-slate-500"> (새로 정하기, {PASSWORD_MIN}자 이상)</span>}
                </span>
                <input
                  type="password" autoComplete={mode === 'join' ? 'new-password' : 'current-password'} value={password}
                  onChange={(e) => setPassword(e.target.value)} className={field}
                />
              </label>
            )}
            {error && <p role="alert" className="text-sm text-rose-600 break-keep">{error}</p>}
            {info && <p role="status" className="text-sm text-emerald-700 break-keep">{info}</p>}
            <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
              {busy ? '잠시만요…' : submitLabel}
            </button>
          </form>

          {mode === 'login' && (
            <p className="text-sm text-slate-500 text-center break-keep">비밀번호를 잊었으면 담당 교수님께 말해 주세요.</p>
          )}
          {mode === 'teacher' && (
            <>
              <button type="button" onClick={google} className={`${btnGhost} w-full`}>Google 계정으로 계속하기</button>
              <button type="button" onClick={() => change('reset')} className="w-full text-sm text-slate-600 underline">
                비밀번호를 잊었어요
              </button>
            </>
          )}
          {mode === 'reset' && (
            <button type="button" onClick={() => change('teacher')} className="w-full text-sm text-slate-600 underline">
              교수자 로그인으로 돌아가기
            </button>
          )}
        </div>

        <p className="text-center text-sm">
          {student
            ? <button type="button" onClick={() => change('teacher')} className="text-slate-600 underline">교수자이신가요?</button>
            : <button type="button" onClick={() => change('login')} className="text-slate-600 underline">학생 로그인으로 돌아가기</button>}
        </p>
      </div>
    </div>
  );
}
