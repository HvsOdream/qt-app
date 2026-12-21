-- ============================================================
-- QuestAI Migration 1: 학생 프로필 (로그인 뒤 첫 단계)
-- Supabase SQL Editor에서 실행
-- ============================================================

-- 로그인한 사람의 프로필. 진로 선택지와 AI 추천이 학과·학년에 따라 달라지므로 먼저 받는다.
CREATE TABLE IF NOT EXISTS quest_profiles (
  user_id         text PRIMARY KEY,                 -- auth.users.id
  name            text NOT NULL,                    -- 화면에 부르는 이름
  department      text NOT NULL,                    -- 학과
  grade           int  NOT NULL CHECK (grade BETWEEN 1 AND 4),
  career_clarity  text NOT NULL
                  CHECK (career_clarity IN ('decided', 'exploring', 'unknown')),
  created_at      timestamptz DEFAULT now(),
  updated_at      timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_quest_profiles_dept ON quest_profiles (department, grade);

-- RLS: 정책을 두지 않는다 → 브라우저에서 직접 접근 불가.
-- 모든 접근은 API Route(service_role)에서 로그인 사용자를 확인한 뒤 이루어진다.
ALTER TABLE quest_profiles ENABLE ROW LEVEL SECURITY;
