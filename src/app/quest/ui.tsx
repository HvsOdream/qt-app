'use client';

// /quest 화면 공통 조각. 디자인 시안이 오기 전까지 쓰는 기본 스타일이다.
export const inputCls =
  'h-11 px-3 rounded-lg border border-slate-300 bg-white text-base outline-none focus:border-[#1B3F8B] focus:ring-2 focus:ring-[#1B3F8B]/20';
export const btnPrimary =
  'h-11 px-4 rounded-lg bg-[#1B3F8B] text-white text-sm font-bold disabled:opacity-40 hover:bg-[#16357a] transition';
export const btnGhost =
  'h-11 px-4 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-700 disabled:opacity-40 hover:bg-slate-50 transition';

export type Api = (path: string, init?: RequestInit) => Promise<Response>;

export async function json<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || '문제가 생겼어요'), { status: res.status });
  return data as T;
}
