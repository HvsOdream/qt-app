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

-- 학번으로 가입한 학생 계정. 학생은 참여 코드 + 학번 + 비밀번호로 가입하고, 학번 + 비밀번호로 로그인한다.
-- 로그인 계정 자체는 auth.users에 있고(메일을 보내지 않는 내부 주소), 여기에는 학번과 계정의 연결만 둔다.
CREATE TABLE IF NOT EXISTS quest_students (
  student_no  text PRIMARY KEY,
  user_id     text NOT NULL UNIQUE,
  created_at  timestamptz DEFAULT now()
);

ALTER TABLE quest_students ENABLE ROW LEVEL SECURITY;

-- 진로 목적. 학생마다 하나이며 바꿀 수 있다. undecided = "아직 모르겠어요"로 넘어간 학생.
CREATE TABLE IF NOT EXISTS quest_purposes (
  user_id      text PRIMARY KEY,
  undecided    boolean NOT NULL DEFAULT false,
  career_id    text,                               -- 학과 선택지에서 골랐으면 그 id
  career_name  text,
  statement    text,                               -- 목적 한 줄: "게임 기획자의 역량 갖추기"
  reason       text,
  updated_at   timestamptz DEFAULT now()
);

ALTER TABLE quest_purposes ENABLE ROW LEVEL SECURITY;

-- AI 맞춤 계획(첫 3걸음). 걸음은 규칙으로 고르고 이유 문장은 AI가 쓴다.
-- basis(학과·학년·목적)가 달라지면 다시 만든다. 같으면 저장된 것을 그대로 쓴다.
CREATE TABLE IF NOT EXISTS quest_plans (
  user_id     text PRIMARY KEY,
  steps       jsonb NOT NULL,                      -- [{ kind, title, detail, reason }]
  basis       text NOT NULL,
  ai_written  boolean NOT NULL DEFAULT false,      -- 이유를 AI가 썼는지, 기본 문장인지
  created_at  timestamptz DEFAULT now()
);

ALTER TABLE quest_plans ENABLE ROW LEVEL SECURITY;

-- 실습 트랙의 유형별 정복 기록 (AICE Basic 분석 실습).
-- 같은 유형을 서로 다른 데이터로 연속 3회 맞히면 mastered_at이 찍힌다.
CREATE TABLE IF NOT EXISTS quest_skill_progress (
  user_id     text NOT NULL,
  track       text NOT NULL,                       -- 'aice-basic'
  skill       text NOT NULL,                       -- 문제 유형 id
  streak      jsonb NOT NULL DEFAULT '[]'::jsonb,  -- 이번 연속 정답에 쓰인 데이터 id
  mastered_at timestamptz,
  attempts    integer NOT NULL DEFAULT 0,
  correct     integer NOT NULL DEFAULT 0,
  updated_at  timestamptz DEFAULT now(),
  PRIMARY KEY (user_id, track, skill)
);

ALTER TABLE quest_skill_progress ENABLE ROW LEVEL SECURITY;
