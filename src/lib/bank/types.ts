// 자격증 기출 문제 통합 은행 — 공통 타입과 기준값

export type BankStatus = 'pending' | 'approved' | 'held' | 'discarded';
// upload: 파일로 올린 기출 / wn_scan: 오답노트 스캔 원본 / wn_generated: 오답노트 유사문제 / question_bank: 주제 생성 문제
export type BankSource = 'upload' | 'wn_scan' | 'wn_generated' | 'question_bank';

export const STATUSES: BankStatus[] = ['pending', 'approved', 'held', 'discarded'];
export const STATUS_LABEL: Record<BankStatus, string> = {
  pending: '검수 대기',
  approved: '승인',
  held: '보류',
  discarded: '폐기',
};
export const SOURCE_LABEL: Record<BankSource, string> = {
  upload: '기출 파일',
  wn_scan: '오답노트 스캔',
  wn_generated: '오답노트 유사문제',
  question_bank: '주제 생성 문제',
};

// QuestAI 데이터모델 v0.1의 잠금 해제 기준: 과목(노드)당 검수 문항 30개, 시험(분야)당 300개
export const NODE_TARGET = 30;
export const EXAM_TARGET = 300;
// 이 값 이상으로 비슷하면 "중복 의심"으로 표시한다 (글자 두 개 묶음의 자카드 유사도).
// 표현만 바꾼 같은 문항이 0.6 안팎, 같은 과목의 다른 문항이 0.45 이하로 나와 0.6으로 잡았다.
// 실제 기출을 넣어 본 뒤 놓치는 중복이 많으면 낮추고, 잘못 걸리는 문항이 많으면 높인다.
export const DUP_THRESHOLD = 0.6;
export const UNCLASSIFIED = '미분류';

export interface BankItem {
  id: string;
  exam: string; // 시험명 = QuestAI 분야(domain)
  node: string; // 과목·단원 = QuestAI 노드
  year: number | null;
  round: number | null;
  number: number | null;
  body: string;
  choices: string[];
  answer: string; // 객관식은 정답 보기 번호("1"~), 그 밖에는 정답 글
  explanation: string | null;
  difficulty: number; // 1~5
  source: BankSource;
  origin_id: string | null; // 기존 테이블에서 가져온 경우 그 행의 id
  body_hash: string;
  status: BankStatus;
  duplicate_of: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

// 파일에서 읽은 한 문항 (아직 저장 전)
export interface ParsedRow {
  exam: string;
  node: string;
  year: number | null;
  round: number | null;
  number: number | null;
  body: string;
  choices: string[];
  answer: string;
  explanation: string | null;
  difficulty: number | null;
}

export type NewBankItem = Omit<BankItem, 'id' | 'created_at' | 'updated_at'>;

export interface BankFilter {
  exam?: string;
  node?: string;
  status?: BankStatus;
  dupOnly?: boolean;
  q?: string;
  limit?: number;
  offset?: number;
  // review: 검수 우선순위 순(확인 필요 > 중복 의심 > 일반), 그 밖에는 최신순
  order?: 'review' | 'recent';
}
