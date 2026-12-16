// API로 들어온 값을 믿지 않고 형태를 맞춘다
import type { BankStatus, ParsedRow } from './types';
import { STATUSES } from './types';
import { normalizeAnswer } from './text';

export const MAX_IMPORT_ROWS = 3000;
const MAX_BODY = 8000;
const MAX_CHOICE = 2000;

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v : v == null ? '' : String(v)).trim().slice(0, max);

export function intOrNull(v: unknown, min: number, max: number): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : parseInt(String(v), 10);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

export function cleanChoices(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((c) => str(c, MAX_CHOICE)).filter(Boolean).slice(0, 10);
}

export function isStatus(v: unknown): v is BankStatus {
  return typeof v === 'string' && (STATUSES as string[]).includes(v);
}

export function cleanRow(v: unknown): ParsedRow | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  const body = str(r.body, MAX_BODY);
  if (!body) return null;
  const choices = cleanChoices(r.choices);
  return {
    exam: str(r.exam, 100),
    node: str(r.node, 100),
    year: intOrNull(r.year, 1950, 2100),
    round: intOrNull(r.round, 1, 99),
    number: intOrNull(r.number, 1, 999),
    body,
    choices,
    answer: normalizeAnswer(str(r.answer, MAX_CHOICE), choices),
    explanation: str(r.explanation, MAX_BODY) || null,
    difficulty: intOrNull(r.difficulty, 1, 5),
  };
}

export { str as cleanStr };
