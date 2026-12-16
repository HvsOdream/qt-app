// 은행 저장소. 운영은 Supabase(cert_bank 테이블), 개발·테스트는 메모리 저장소를 쓴다.
import type { SupabaseClient } from '@supabase/supabase-js';
import { getServiceClient } from '@/lib/supabase';
import type { BankFilter, BankItem, BankSource, NewBankItem } from './types';
import type { Existing } from './merge';
import type { LightItem } from './stats';
import { issuesOf } from './text';

// 기존 테이블(question_bank·wrong_note)에서 읽어 온 문항
export interface LegacyRow {
  source: Exclude<BankSource, 'upload'>;
  origin_id: string;
  subject: string;
  topic: string;
  body: string;
  choices: string[];
  answer: string;
  explanation: string | null;
  difficulty: number | null;
}

export type BankPatch = Partial<
  Pick<
    BankItem,
    | 'exam' | 'node' | 'year' | 'round' | 'number' | 'body' | 'choices' | 'answer' | 'explanation'
    | 'difficulty' | 'status' | 'duplicate_of' | 'reviewed_by' | 'reviewed_at' | 'body_hash'
  >
>;

export interface BankStore {
  list(filter: BankFilter): Promise<{ items: BankItem[]; total: number }>;
  get(id: string): Promise<BankItem | null>;
  getMany(ids: string[]): Promise<BankItem[]>;
  existing(): Promise<Existing[]>;
  light(): Promise<LightItem[]>;
  originIds(): Promise<Set<string>>; // `${source}:${origin_id}`
  insert(rows: (NewBankItem & { id: string })[]): Promise<number>;
  update(id: string, patch: BankPatch): Promise<BankItem | null>;
  updateMany(ids: string[], patch: BankPatch): Promise<number>;
  legacy(): Promise<LegacyRow[]>;
}

// 검수 우선순위: 확인이 필요한 문항 > 중복 의심 > 일반. 같은 순위 안에서는 시험·연도·회차·번호 순.
export function reviewRank(item: BankItem): number {
  if (issuesOf(item).some((i) => !i.endsWith('미분류'))) return 0;
  if (item.duplicate_of) return 1;
  return 2;
}

function compareReview(a: BankItem, b: BankItem): number {
  return (
    reviewRank(a) - reviewRank(b) ||
    a.exam.localeCompare(b.exam, 'ko') ||
    (a.year ?? 0) - (b.year ?? 0) ||
    (a.round ?? 0) - (b.round ?? 0) ||
    (a.number ?? 0) - (b.number ?? 0) ||
    a.created_at.localeCompare(b.created_at) ||
    a.id.localeCompare(b.id)
  );
}

function matches(it: BankItem, f: BankFilter): boolean {
  if (f.exam && it.exam !== f.exam) return false;
  if (f.node && it.node !== f.node) return false;
  if (f.status && it.status !== f.status) return false;
  if (f.dupOnly && !it.duplicate_of) return false;
  if (f.q) {
    const q = f.q.toLowerCase();
    const hay = `${it.body}\n${it.choices.join('\n')}\n${it.explanation || ''}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

function page(items: BankItem[], f: BankFilter) {
  const sorted = [...items].sort(
    f.order === 'review'
      ? compareReview
      : (a, b) => b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id),
  );
  const offset = Math.max(0, f.offset ?? 0);
  const limit = Math.min(200, Math.max(1, f.limit ?? 50));
  return { items: sorted.slice(offset, offset + limit), total: sorted.length };
}

// ─── 메모리 저장소 ───
export class MemoryBankStore implements BankStore {
  items: BankItem[] = [];
  legacyRows: LegacyRow[] = [];
  private tick = 0;

  // 같은 시각에 넣어도 순서가 흔들리지 않도록 1ms씩 늘린다
  private now(): string {
    return new Date(Date.now() + this.tick++).toISOString();
  }

  async list(filter: BankFilter) {
    return page(this.items.filter((it) => matches(it, filter)), filter);
  }
  async get(id: string) {
    return this.items.find((i) => i.id === id) || null;
  }
  async getMany(ids: string[]) {
    const set = new Set(ids);
    return this.items.filter((i) => set.has(i.id));
  }
  async existing() {
    return this.items.map(({ id, exam, body, choices, body_hash }) => ({ id, exam, body, choices, body_hash }));
  }
  async light() {
    return this.items.map(({ exam, node, status, duplicate_of, source }) => ({ exam, node, status, duplicate_of, source }));
  }
  async originIds() {
    return new Set(this.items.filter((i) => i.origin_id).map((i) => `${i.source}:${i.origin_id}`));
  }
  async insert(rows: (NewBankItem & { id: string })[]) {
    for (const r of rows) {
      const ts = this.now();
      this.items.push({ ...r, created_at: ts, updated_at: ts });
    }
    return rows.length;
  }
  async update(id: string, patch: BankPatch) {
    const it = this.items.find((i) => i.id === id);
    if (!it) return null;
    Object.assign(it, patch, { updated_at: this.now() });
    return it;
  }
  async updateMany(ids: string[], patch: BankPatch) {
    let n = 0;
    for (const id of ids) if (await this.update(id, patch)) n++;
    return n;
  }
  async legacy() {
    return this.legacyRows;
  }
}

// ─── Supabase 저장소 ───
const TABLE = 'cert_bank';
const PAGE = 1000; // Supabase는 한 번에 1,000행까지만 돌려준다
const COLUMNS =
  'id, exam, node, year, round, number, body, choices, answer, explanation, difficulty, source, origin_id, body_hash, status, duplicate_of, reviewed_by, reviewed_at, created_by, created_at, updated_at';

function fail(error: { message: string; code?: string } | null): void {
  if (!error) return;
  if (error.code === '42P01' || error.code === 'PGRST205' || /cert_bank/.test(error.message) && /not (exist|find)|does not exist|Could not find/.test(error.message)) {
    throw new Error('cert_bank 테이블이 없습니다. supabase_migration_cert_bank.sql을 Supabase SQL Editor에서 실행해 주세요.');
  }
  throw new Error(error.message);
}

const asChoices = (v: unknown): string[] => (Array.isArray(v) ? v.map((c) => String(c)) : []);

export class SupabaseBankStore implements BankStore {
  constructor(private db: SupabaseClient) {}

  private async all<T>(table: string, columns: string, orderBy = 'id'): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await this.db.from(table).select(columns).order(orderBy).range(from, from + PAGE - 1);
      fail(error);
      out.push(...((data || []) as T[]));
      if (!data || data.length < PAGE) break;
    }
    return out;
  }

  async list(filter: BankFilter) {
    // 검수 순서는 본문·정답 상태로 정해지므로 조건에 맞는 문항을 모두 읽어 정렬한다
    if (filter.order === 'review') {
      const all = await this.all<BankItem>(TABLE, COLUMNS);
      return page(all.map((r) => ({ ...r, choices: asChoices(r.choices) })).filter((it) => matches(it, filter)), filter);
    }
    const offset = Math.max(0, filter.offset ?? 0);
    const limit = Math.min(200, Math.max(1, filter.limit ?? 50));
    let q = this.db.from(TABLE).select(COLUMNS, { count: 'exact' });
    if (filter.exam) q = q.eq('exam', filter.exam);
    if (filter.node) q = q.eq('node', filter.node);
    if (filter.status) q = q.eq('status', filter.status);
    if (filter.dupOnly) q = q.not('duplicate_of', 'is', null);
    if (filter.q) q = q.ilike('body', `%${filter.q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`);
    const { data, error, count } = await q
      .order('created_at', { ascending: false })
      .order('id')
      .range(offset, offset + limit - 1);
    fail(error);
    return {
      items: ((data || []) as BankItem[]).map((r) => ({ ...r, choices: asChoices(r.choices) })),
      total: count || 0,
    };
  }

  async get(id: string) {
    const { data, error } = await this.db.from(TABLE).select(COLUMNS).eq('id', id).maybeSingle();
    fail(error);
    return data ? { ...(data as BankItem), choices: asChoices((data as BankItem).choices) } : null;
  }

  async getMany(ids: string[]) {
    const out: BankItem[] = [];
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = await this.db.from(TABLE).select(COLUMNS).in('id', ids.slice(i, i + 200));
      fail(error);
      out.push(...((data || []) as BankItem[]).map((r) => ({ ...r, choices: asChoices(r.choices) })));
    }
    return out;
  }

  async existing() {
    const rows = await this.all<Existing>(TABLE, 'id, exam, body, choices, body_hash');
    return rows.map((r) => ({ ...r, choices: asChoices(r.choices) }));
  }

  async light() {
    return this.all<LightItem>(TABLE, 'exam, node, status, duplicate_of, source');
  }

  async originIds() {
    const { data, error } = await this.db.from(TABLE).select('source, origin_id').not('origin_id', 'is', null).limit(1);
    fail(error);
    if (!data?.length) return new Set<string>();
    const rows = await this.all<{ source: string; origin_id: string | null }>(TABLE, 'source, origin_id');
    return new Set(rows.filter((r) => r.origin_id).map((r) => `${r.source}:${r.origin_id}`));
  }

  async insert(rows: (NewBankItem & { id: string })[]) {
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await this.db.from(TABLE).insert(rows.slice(i, i + 500));
      fail(error);
    }
    return rows.length;
  }

  async update(id: string, patch: BankPatch) {
    const { data, error } = await this.db
      .from(TABLE)
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select(COLUMNS)
      .maybeSingle();
    fail(error);
    return data ? { ...(data as BankItem), choices: asChoices((data as BankItem).choices) } : null;
  }

  async updateMany(ids: string[], patch: BankPatch) {
    let n = 0;
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = await this.db
        .from(TABLE)
        .update({ ...patch, updated_at: new Date().toISOString() })
        .in('id', ids.slice(i, i + 200))
        .select('id');
      fail(error);
      n += data?.length || 0;
    }
    return n;
  }

  async legacy() {
    const out: LegacyRow[] = [];
    type QB = { id: string; subject: string | null; topic: string | null; question_text: string; choices: unknown; correct_answer: string | null; explanation: string | null; difficulty: number | null };
    type WN = QB & { source: string | null };
    const qb = await this.all<QB>('question_bank', 'id, subject, topic, question_text, choices, correct_answer, explanation, difficulty');
    for (const r of qb) {
      out.push({
        source: 'question_bank', origin_id: r.id, subject: r.subject || '', topic: r.topic || '',
        body: r.question_text || '', choices: asChoices(r.choices), answer: r.correct_answer || '',
        explanation: r.explanation, difficulty: r.difficulty,
      });
    }
    const wn = await this.all<WN>('wrong_note', 'id, subject, topic, question_text, choices, correct_answer, explanation, source');
    for (const r of wn) {
      out.push({
        source: r.source === 'generated' ? 'wn_generated' : 'wn_scan', origin_id: r.id, subject: r.subject || '',
        topic: r.topic || '', body: r.question_text || '', choices: asChoices(r.choices),
        answer: r.correct_answer || '', explanation: r.explanation, difficulty: null,
      });
    }
    return out;
  }
}

// ─── 저장소 고르기 ───
// 개발 모드: 운영이 아닌 환경에서 BANK_DEV_MODE=1 이면 로그인 없이 메모리 저장소로 동작한다.
export function isBankDevMode(): boolean {
  return process.env.NODE_ENV !== 'production' && process.env.BANK_DEV_MODE === '1';
}

const g = globalThis as unknown as { __bankMemoryStore?: MemoryBankStore };

export function getMemoryStore(): MemoryBankStore {
  if (!g.__bankMemoryStore) g.__bankMemoryStore = new MemoryBankStore();
  return g.__bankMemoryStore;
}

export function getBankStore(): BankStore {
  return isBankDevMode() ? getMemoryStore() : new SupabaseBankStore(getServiceClient());
}
