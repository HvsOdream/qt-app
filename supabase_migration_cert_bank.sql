-- ============================================================
-- BloomLens Migration: 자격증 기출 문제 통합 은행 (/bank 화면)
-- Supabase SQL Editor에서 실행. 여러 번 실행해도 안전하다.
-- ============================================================

CREATE TABLE IF NOT EXISTS cert_bank (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam          text NOT NULL,                     -- 시험명 = QuestAI 분야(domain)
  node          text NOT NULL,                     -- 과목·단원 = QuestAI 노드
  year          int,
  round         int,
  number        int,
  body          text NOT NULL,
  choices       jsonb NOT NULL DEFAULT '[]'::jsonb,
  answer        text NOT NULL DEFAULT '',          -- 객관식은 정답 보기 번호("1"~), 그 밖에는 정답 글
  explanation   text,
  difficulty    int  NOT NULL DEFAULT 3 CHECK (difficulty BETWEEN 1 AND 5),
  source        text NOT NULL DEFAULT 'upload'
                CHECK (source IN ('upload', 'wn_scan', 'wn_generated', 'question_bank')),
  origin_id     text,                              -- 기존 테이블에서 가져온 행의 id
  body_hash     text NOT NULL,                     -- 본문+보기 정규화 해시 (완전 중복 차단)
  status        text NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'approved', 'held', 'discarded')),
  duplicate_of  uuid REFERENCES cert_bank(id) ON DELETE SET NULL,
  reviewed_by   text,
  reviewed_at   timestamptz,
  created_by    text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- 같은 문항은 한 번만 들어간다
CREATE UNIQUE INDEX IF NOT EXISTS uq_cert_bank_hash   ON cert_bank (body_hash);
-- 기존 테이블의 같은 행을 두 번 가져오지 않는다
CREATE UNIQUE INDEX IF NOT EXISTS uq_cert_bank_origin ON cert_bank (source, origin_id) WHERE origin_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_cert_bank_exam_node    ON cert_bank (exam, node);
CREATE INDEX IF NOT EXISTS idx_cert_bank_status       ON cert_bank (status);

-- RLS: 정책을 두지 않는다 → 브라우저에서 직접 접근 불가.
-- 모든 접근은 API Route(service_role)에서 교수자 계정을 확인한 뒤 이루어진다.
ALTER TABLE cert_bank ENABLE ROW LEVEL SECURITY;
