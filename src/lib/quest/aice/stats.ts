// AICE 실습의 계산. 문제의 정답과 화면의 "데이터 살펴보기" 도구가 같은 함수를 쓴다.
export type Cell = string | number | null;
export type Row = Record<string, Cell>;

export const isMissing = (v: Cell | undefined) => v === null || v === undefined || v === '';
export const column = (rows: Row[], name: string): Cell[] => rows.map((r) => r[name] ?? null);
export const missingCount = (rows: Row[], name: string) => column(rows, name).filter(isMissing).length;

export function numbers(rows: Row[], name: string): number[] {
  return column(rows, name).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function mean(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

// 값별 건수, 많은 순. 결측치는 세지 않는다.
export function valueCounts(rows: Row[], name: string): { value: string; count: number }[] {
  const m = new Map<string, number>();
  for (const v of column(rows, name)) if (!isMissing(v)) m.set(String(v), (m.get(String(v)) || 0) + 1);
  return [...m.entries()].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, 'ko'));
}

export const mode = (rows: Row[], name: string) => valueCounts(rows, name)[0] ?? null;

// 피어슨 상관계수. 두 값이 모두 있는 행만 쓴다.
export function pearson(rows: Row[], a: string, b: string): number | null {
  const pairs = rows.map((r) => [r[a], r[b]]).filter((p): p is [number, number] => typeof p[0] === 'number' && typeof p[1] === 'number');
  if (pairs.length < 2) return null;
  const ma = mean(pairs.map((p) => p[0]))!;
  const mb = mean(pairs.map((p) => p[1]))!;
  let sab = 0, saa = 0, sbb = 0;
  for (const [x, y] of pairs) { sab += (x - ma) * (y - mb); saa += (x - ma) ** 2; sbb += (y - mb) ** 2; }
  return saa && sbb ? sab / Math.sqrt(saa * sbb) : null;
}

export type Condition = { column: string; value: string };
export const matches = (row: Row, conds: Condition[]) => conds.every((c) => !isMissing(row[c.column]) && String(row[c.column]) === c.value);
export const countWhere = (rows: Row[], conds: Condition[]) => rows.filter((r) => matches(r, conds)).length;

// 결측치를 최빈값으로 채운 새 데이터
export function fillWithMode(rows: Row[], name: string): Row[] {
  const m = mode(rows, name);
  if (!m) return rows;
  return rows.map((r) => (isMissing(r[name]) ? { ...r, [name]: m.value } : r));
}

export const round2 = (n: number) => Math.round(n * 100) / 100;
