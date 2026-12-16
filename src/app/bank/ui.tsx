'use client';

// /bank 화면 공통 조각
import type { BankItem, BankStatus } from '@/lib/bank/types';
import { STATUS_LABEL } from '@/lib/bank/types';

export type Api = (path: string, init?: RequestInit) => Promise<Response>;

export async function json<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || '오류가 발생했습니다'), { status: res.status });
  return data as T;
}

export const inputCls =
  'h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:border-[#1B3F8B] focus:ring-2 focus:ring-[#1B3F8B]/20';
export const btnPrimary =
  'h-10 px-4 rounded-lg bg-[#1B3F8B] text-white text-sm font-bold disabled:opacity-40 hover:bg-[#16357a] transition';
export const btnGhost =
  'h-10 px-4 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-700 disabled:opacity-40 hover:bg-slate-50 transition';

const STATUS_CLS: Record<BankStatus, string> = {
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-emerald-100 text-emerald-800',
  held: 'bg-slate-200 text-slate-700',
  discarded: 'bg-rose-100 text-rose-700',
};

export function StatusBadge({ status }: { status: BankStatus }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_CLS[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export function Badge({ children, tone = 'slate' }: { children: React.ReactNode; tone?: 'slate' | 'rose' | 'violet' }) {
  const cls = { slate: 'bg-slate-100 text-slate-600', rose: 'bg-rose-100 text-rose-700', violet: 'bg-violet-100 text-violet-700' }[tone];
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold ${cls}`}>{children}</span>;
}

export function Stat({ label, value, unit, hint }: { label: string; value: string | number; unit?: string; hint?: string }) {
  return (
    <div className="bg-white rounded-2xl px-5 py-4 shadow-sm">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-2xl font-extrabold mt-1">
        {typeof value === 'number' ? value.toLocaleString() : value}
        {unit && <span className="text-sm font-medium text-slate-500"> {unit}</span>}
      </p>
      {hint && <p className="text-xs text-slate-400 mt-1">{hint}</p>}
    </div>
  );
}

export function Bar({ value, max, done }: { value: number; max: number; done?: boolean }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="flex items-center gap-2">
      <div
        className="flex-1 h-2 rounded bg-slate-200 overflow-hidden"
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
      >
        <div className={`h-full rounded ${done ? 'bg-emerald-500' : 'bg-[#1B3F8B]'}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="w-20 text-right text-xs font-bold tabular-nums">
        {value.toLocaleString()} / {max.toLocaleString()}
      </span>
    </div>
  );
}

export function Card({ title, desc, children, right }: { title?: string; desc?: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="bg-white rounded-2xl shadow-sm p-6 space-y-4">
      {(title || right) && (
        <div className="flex items-start justify-between gap-4">
          <div>
            {title && <h2 className="font-extrabold">{title}</h2>}
            {desc && <p className="text-sm text-slate-500 mt-1">{desc}</p>}
          </div>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-sm text-slate-500">{children}</div>;
}

export function refOf(it: Pick<BankItem, 'year' | 'round' | 'number'>): string {
  const parts: string[] = [];
  if (it.year) parts.push(`${it.year}년`);
  if (it.round) parts.push(`${it.round}회`);
  if (it.number) parts.push(`${it.number}번`);
  return parts.join(' ') || '-';
}

// 엑셀에서 저장한 CSV는 EUC-KR인 경우가 많다. UTF-8로 읽히지 않으면 EUC-KR로 읽는다.
export async function readTextFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder('euc-kr').decode(buf);
  }
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
