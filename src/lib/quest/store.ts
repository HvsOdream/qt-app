// QuestAI 저장소. 운영은 Supabase, 개발·테스트는 메모리 저장소를 쓴다.
// 화면과 API는 이 인터페이스만 보므로, 나중에 DB를 옮겨도(Azure 등) 여기만 바꾸면 된다.
import type { SupabaseClient } from '@supabase/supabase-js';
import { getServiceClient } from '@/lib/supabase';
import type { SkillProgress } from './aice/questions';
import type { PlanStep, QuestPlan } from './plan';
import type { ProfileInput, PurposeInput, QuestProfile, QuestPurpose } from './types';

export interface QuestStore {
  getProfile(userId: string): Promise<QuestProfile | null>;
  saveProfile(userId: string, input: ProfileInput): Promise<QuestProfile>;
  getPurpose(userId: string): Promise<QuestPurpose | null>;
  savePurpose(userId: string, input: PurposeInput): Promise<QuestPurpose>;
  getPlan(userId: string): Promise<QuestPlan | null>;
  savePlan(userId: string, plan: { steps: PlanStep[]; basis: string; ai_written: boolean }): Promise<QuestPlan>;
  // 트랙(예: 'aice-basic')의 유형별 정복 기록
  getSkillProgress(userId: string, track: string): Promise<Record<string, SkillProgress>>;
  saveSkillProgress(userId: string, track: string, skill: string, progress: SkillProgress): Promise<void>;
}

export class MemoryQuestStore implements QuestStore {
  profiles = new Map<string, QuestProfile>();

  async getProfile(userId: string) {
    return this.profiles.get(userId) ?? null;
  }

  async saveProfile(userId: string, input: ProfileInput) {
    const now = new Date().toISOString();
    const prev = this.profiles.get(userId);
    const row: QuestProfile = { user_id: userId, ...input, created_at: prev?.created_at ?? now, updated_at: now };
    this.profiles.set(userId, row);
    return row;
  }

  purposes = new Map<string, QuestPurpose>();

  async getPurpose(userId: string) {
    return this.purposes.get(userId) ?? null;
  }

  async savePurpose(userId: string, input: PurposeInput) {
    const row: QuestPurpose = { user_id: userId, ...input, updated_at: new Date().toISOString() };
    this.purposes.set(userId, row);
    return row;
  }

  plans = new Map<string, QuestPlan>();

  async getPlan(userId: string) {
    return this.plans.get(userId) ?? null;
  }

  async savePlan(userId: string, plan: { steps: PlanStep[]; basis: string; ai_written: boolean }) {
    const row: QuestPlan = { user_id: userId, ...plan, created_at: new Date().toISOString() };
    this.plans.set(userId, row);
    return row;
  }

  progress = new Map<string, Record<string, SkillProgress>>();

  async getSkillProgress(userId: string, track: string) {
    return { ...(this.progress.get(`${userId}|${track}`) ?? {}) };
  }

  async saveSkillProgress(userId: string, track: string, skill: string, progress: SkillProgress) {
    const key = `${userId}|${track}`;
    this.progress.set(key, { ...(this.progress.get(key) ?? {}), [skill]: progress });
  }
}

const PLAN_COLUMNS = 'user_id, steps, basis, ai_written, created_at';
const PURPOSE_COLUMNS = 'user_id, undecided, career_id, career_name, statement, reason, updated_at';
const COLUMNS = 'user_id, name, department, grade, career_clarity, created_at, updated_at';

export class SupabaseQuestStore implements QuestStore {
  constructor(private db: SupabaseClient) {}

  async getProfile(userId: string) {
    const { data, error } = await this.db
      .from('quest_profiles').select(COLUMNS).eq('user_id', userId).maybeSingle();
    if (error) throw new Error(error.message);
    return (data as QuestProfile | null) ?? null;
  }

  async saveProfile(userId: string, input: ProfileInput) {
    const { data, error } = await this.db
      .from('quest_profiles')
      .upsert({ user_id: userId, ...input, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
      .select(COLUMNS)
      .single();
    if (error) throw new Error(error.message);
    return data as QuestProfile;
  }

  async getPurpose(userId: string) {
    const { data, error } = await this.db
      .from('quest_purposes').select(PURPOSE_COLUMNS).eq('user_id', userId).maybeSingle();
    if (error) throw new Error(error.message);
    return (data as QuestPurpose | null) ?? null;
  }

  async savePurpose(userId: string, input: PurposeInput) {
    const { data, error } = await this.db
      .from('quest_purposes')
      .upsert({ user_id: userId, ...input, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
      .select(PURPOSE_COLUMNS)
      .single();
    if (error) throw new Error(error.message);
    return data as QuestPurpose;
  }

  async getPlan(userId: string) {
    const { data, error } = await this.db
      .from('quest_plans').select(PLAN_COLUMNS).eq('user_id', userId).maybeSingle();
    if (error) throw new Error(error.message);
    return (data as QuestPlan | null) ?? null;
  }

  async savePlan(userId: string, plan: { steps: PlanStep[]; basis: string; ai_written: boolean }) {
    const { data, error } = await this.db
      .from('quest_plans')
      .upsert({ user_id: userId, ...plan, created_at: new Date().toISOString() }, { onConflict: 'user_id' })
      .select(PLAN_COLUMNS)
      .single();
    if (error) throw new Error(error.message);
    return data as QuestPlan;
  }

  async getSkillProgress(userId: string, track: string) {
    const { data, error } = await this.db
      .from('quest_skill_progress')
      .select('skill, streak, mastered_at, attempts, correct')
      .eq('user_id', userId).eq('track', track);
    if (error) throw new Error(error.message);
    const out: Record<string, SkillProgress> = {};
    for (const r of data ?? []) {
      out[r.skill] = { streak: r.streak ?? [], mastered_at: r.mastered_at, attempts: r.attempts, correct: r.correct };
    }
    return out;
  }

  async saveSkillProgress(userId: string, track: string, skill: string, progress: SkillProgress) {
    const { error } = await this.db
      .from('quest_skill_progress')
      .upsert({ user_id: userId, track, skill, ...progress, updated_at: new Date().toISOString() }, { onConflict: 'user_id,track,skill' });
    if (error) throw new Error(error.message);
  }
}

// 개발 모드: 로그인 없이 메모리에만 저장한다. 운영 빌드에서는 무시된다.
export function isQuestDevMode(): boolean {
  return process.env.NODE_ENV !== 'production' && process.env.QUEST_DEV_MODE === '1';
}

const g = globalThis as unknown as { __questMemoryStore?: MemoryQuestStore };

export function getMemoryStore(): MemoryQuestStore {
  if (!g.__questMemoryStore) g.__questMemoryStore = new MemoryQuestStore();
  return g.__questMemoryStore;
}

export function getQuestStore(): QuestStore {
  return isQuestDevMode() ? getMemoryStore() : new SupabaseQuestStore(getServiceClient());
}
