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
