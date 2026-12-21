// QuestAI 저장소. 운영은 Supabase, 개발·테스트는 메모리 저장소를 쓴다.
// 화면과 API는 이 인터페이스만 보므로, 나중에 DB를 옮겨도(Azure 등) 여기만 바꾸면 된다.
import type { SupabaseClient } from '@supabase/supabase-js';
import { getServiceClient } from '@/lib/supabase';
import type { ProfileInput, QuestProfile } from './types';

export interface QuestStore {
  getProfile(userId: string): Promise<QuestProfile | null>;
  saveProfile(userId: string, input: ProfileInput): Promise<QuestProfile>;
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
}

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
