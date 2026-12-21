'use client';

// QuestAI 시작 화면: 서비스 한 줄 소개와 로그인·회원가입·비밀번호 재설정
import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { btnGhost, btnPrimary, inputCls } from './ui';

type Mode = 'login' | 'signup' | 'reset';

// 로그인을 마치면 /quest로 돌아오도록 표시해 둔다 (/auth/callback이 읽는다)
function rememberReturn() {
  document.cookie = 'qt_next=/quest; path=/; max-age=900; samesite=lax';
}

// Supabase가 영어로 주는 오류를 학생이 읽을 수 있는 말로 바꾼다
function explain(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return '이메일이나 비밀번호가 맞지 않아요';
  if (m.includes('email not confirmed')) return '가입할 때 받은 메일의 확인 링크를 먼저 눌러 주세요';
  if (m.includes('already registered')) return '이미 가입한 이메일이에요. 로그인해 주세요';
  if (m.includes('password should be at least')) return '비밀번호는 6자 이상으로 정해 주세요';
  if (m.includes('rate limit')) return '요청이 많아 잠시 막혔어요. 조금 뒤에 다시 시도해 주세요';
  if (m.includes('fetch') || m.includes('network')) return '서버에 연결하지 못했어요';
  if (m.includes('invalid') && m.includes('email')) return '이메일 주소를 다시 확인해 주세요';
  return '문제가 생겼어요. 잠시 뒤 다시 시도해 주세요';
}

export function LoginScreen() {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const change = (m: Mode) => { setMode(m); setError(''); setInfo(''); };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(''); setInfo('');
    if (!email.trim()) { setError('이메일을 입력해 주세요'); return; }
    if (mode !== 'reset' && !password) { setError('비밀번호를 입력해 주세요'); return; }
    setBusy(true);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) setError(explain(error.message));
      } else if (mode === 'signup') {
        rememberReturn();
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
        });
        if (error) setError(explain(error.message));
        else if (!data.session) setInfo('확인 메일을 보냈어요. 메일의 링크를 누르면 가입이 끝나요.');
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/auth/reset-password`,
        });
        if (error) setError(explain(error.message));
        else setInfo('비밀번호를 다시 정하는 링크를 메일로 보냈어요.');
      }
    } catch {
      setError('서버에 연결하지 못했어요');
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
    if (error) setError(explain(error.message));
  }

  const submitLabel = { login: '로그인', signup: '가입하기', reset: '재설정 링크 받기' }[mode];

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
          {mode !== 'reset' && (
            <div className="grid grid-cols-2 rounded-lg border border-slate-300 overflow-hidden text-sm" role="tablist">
              {(['login', 'signup'] as const).map((m) => (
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
          )}

          <form onSubmit={submit} className="space-y-3" noValidate>
            {mode === 'reset' && (
              <p className="text-sm text-slate-600 break-keep">가입한 이메일을 적으면 비밀번호를 다시 정하는 링크를 보내 드려요.</p>
            )}
            <label className="block text-sm font-bold space-y-1">
              <span>이메일</span>
              <input
                type="email" autoComplete="email" value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={`${inputCls} w-full font-normal`}
              />
            </label>
            {mode !== 'reset' && (
              <label className="block text-sm font-bold space-y-1">
                <span>비밀번호{mode === 'signup' && <span className="font-normal text-slate-500"> (6자 이상)</span>}</span>
                <input
                  type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${inputCls} w-full font-normal`}
                />
              </label>
            )}
            {error && <p role="alert" className="text-sm text-rose-600 break-keep">{error}</p>}
            {info && <p role="status" className="text-sm text-emerald-700 break-keep">{info}</p>}
            <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
              {busy ? '잠시만요…' : submitLabel}
            </button>
          </form>

          {mode === 'reset' ? (
            <button type="button" onClick={() => change('login')} className="w-full text-sm text-slate-600 underline">
              로그인으로 돌아가기
            </button>
          ) : (
            <>
              <button type="button" onClick={google} className={`${btnGhost} w-full`}>Google 계정으로 계속하기</button>
              {mode === 'login' && (
                <button type="button" onClick={() => change('reset')} className="w-full text-sm text-slate-600 underline">
                  비밀번호를 잊었어요
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
