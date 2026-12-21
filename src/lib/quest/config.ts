// QuestAI 운영 설정. 과정이 바뀌면 여기만 고친다.

// 운영하는 자격증 트랙. 계획과 추천의 자격증 걸음이 이 중 하나를 가리킨다.
// mode: quiz = 객관식 퀴즈(연속 정답 3회로 정복), assignment = 실습 과제형
export interface CertTrack {
  id: string;
  name: string;
  mode: 'quiz' | 'assignment';
  detail: string;
  fallbackReason: (who: string) => string; // AI가 답하지 못할 때 쓰는 이유 문장
}

export const CERT_TRACKS = {
  // 2월 시범의 첫 종목
  computerLiteracy: {
    id: 'computer-literacy-2-written',
    name: '컴퓨터활용능력 2급 필기',
    mode: 'quiz',
    detail: '하루 10분 퀘스트로 기출 문제를 풀며 준비합니다.',
    fallbackReason: (who) => `${who}의 일에도 자료를 표로 정리하고 계산하는 힘이 쓰입니다. 방학 동안 먼저 갖춰 둘 수 있는 역량입니다.`,
  },
  // 두 번째 트랙. 한 데이터를 놓고 15문항을 푸는 실기 시험이라 실습형으로 붙인다 (실습 기능은 설계 중)
  aiceBasic: {
    id: 'aice-basic',
    name: 'AICE Basic',
    mode: 'assignment',
    detail: '코딩 없이 AI 도구로 데이터를 다루는 실습 과제로 준비합니다.',
    fallbackReason: (who) => `${who}의 역량은 AI로 데이터를 다뤄 보는 경험에서 시작합니다. 코딩 없이 실습으로 먼저 익힐 수 있습니다.`,
  },
} satisfies Record<string, CertTrack>;

export const DEFAULT_CERT: CertTrack = CERT_TRACKS.computerLiteracy;

// 목표 진로가 AICE 계열 자격을 권하면 AICE Basic, 그 밖에는 기본 종목을 추천한다
export function certFor(careerCerts: string[] | null): CertTrack {
  return careerCerts?.some((c) => /AICE/i.test(c)) ? CERT_TRACKS.aiceBasic : DEFAULT_CERT;
}

// AI가 문장을 쓸 때 쓰는 모델. 환경변수 QUEST_AI_MODEL로 바꿀 수 있다.
export const questAiModel = () => process.env.QUEST_AI_MODEL || 'claude-opus-5-5';
