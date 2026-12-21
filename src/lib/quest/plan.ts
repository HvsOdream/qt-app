// AI 맞춤 계획: 첫 3걸음.
// 어떤 걸음을 넣을지는 여기의 규칙으로 고르고, AI는 걸음마다 "왜 나에게 필요한지"만 쓴다.
// AI가 답하지 못하면 여기의 기본 문장을 그대로 보여 준다.
import type { Career } from './careers';
import { CERT_TRACKS, DEFAULT_CERT, certFor, type CertTrack } from './config';
import type { QuestProfile, QuestPurpose } from './types';

export type StepKind = 'cert' | 'course' | 'portfolio' | 'research' | 'explore' | 'skilltree';

export interface PlanStep {
  kind: StepKind;
  title: string;
  detail: string;
  reason: string;
  cert_id?: string; // kind가 cert일 때 어느 트랙인지
}

export interface QuestPlan {
  user_id: string;
  steps: PlanStep[];
  basis: string;        // 이 계획을 만든 근거(학과·학년·목적). 달라지면 다시 만든다
  ai_written: boolean;  // 이유 문장을 AI가 썼는지, 기본 문장인지
  created_at: string;
}

export const REASON_MAX = 140;

// 계획이 아직 유효한지 비교하는 열쇠
export function basisOf(profile: QuestProfile, purpose: QuestPurpose): string {
  return [
    profile.department, profile.grade,
    purpose.undecided ? '?' : purpose.career_id || purpose.career_name, purpose.statement || '', Object.values(CERT_TRACKS).map((t) => t.id).join('+'),
  ].join('|');
}

// 학년에 맞는 핵심 교과목: 지금 학년 이후에 열리는 첫 과목, 없으면 첫 과목
function courseFor(career: Career, grade: number) {
  const year = (c: { semester: string | null }) => (c.semester ? Number(c.semester.split('-')[0]) : null);
  return career.courses.find((c) => (year(c) ?? 0) >= grade) ?? career.courses[0] ?? null;
}

const certStep = (track: CertTrack, reason: string): PlanStep => ({
  kind: 'cert', title: `${track.name} 시작하기`, detail: track.detail, reason, cert_id: track.id,
});

export function pickSteps(profile: QuestProfile, purpose: QuestPurpose, career: Career | null): PlanStep[] {
  if (purpose.undecided) {
    return [
      {
        kind: 'explore', title: '진로 탐색 카드로 나에게 맞는 일 찾기',
        detail: '질문 7개를 버튼으로 고르면 어울리는 진로를 보여 줍니다.',
        reason: '목적이 정해지면 무엇을 먼저 할지도 분명해집니다. 고르기만 하면 되니 가볍게 시작해 보세요.',
      },
      certStep(DEFAULT_CERT, '어떤 진로를 고르든 문서와 표를 다루는 힘은 쓰입니다. 목적을 찾는 동안 먼저 쌓아 둘 수 있는 역량입니다.'),
      {
        kind: 'skilltree', title: '스킬트리에서 쌓인 것 확인하기',
        detail: '해 온 일이 스킬과 업적으로 정리됩니다.',
        reason: '무엇을 해 왔는지 눈으로 보면 다음에 하고 싶은 일이 떠오르기 쉽습니다.',
      },
    ];
  }
  const who = purpose.career_name || '목표 직무';
  const track = certFor(career?.certs ?? null);
  const first = certStep(track, track.fallbackReason(who));
  if (career) {
    const course = courseFor(career, profile.grade);
    return [
      first,
      course
        ? {
            kind: 'course', title: `「${course.name}」 수업 챙기기`,
            detail: course.semester ? `${course.semester.replace('-', '학년 ')}학기에 열리는 핵심 교과목입니다.` : '이 진로의 핵심 교과목입니다.',
            reason: `${who}의 역량을 갖추는 데 바탕이 되는 과목입니다. 수업 결과물이 그대로 포트폴리오가 됩니다.`,
          }
        : {
            kind: 'research', title: `${who} 채용 공고 3개 읽어 보기`,
            detail: '공고에서 요구하는 역량을 적어 봅니다.',
            reason: '현업이 무엇을 요구하는지 알면 지금 채울 빈칸이 보입니다.',
          },
      {
        kind: 'portfolio', title: '포트폴리오 목표 정하기',
        detail: `보여 줄 결과물: ${career.portfolio}`,
        reason: `${who}의 역량은 결과물로 보여 줍니다. 무엇을 만들지 미리 정해 두면 수업과 과제가 한곳으로 모입니다.`,
      },
    ];
  }
  return [
    first,
    {
      kind: 'research', title: `${who} 채용 공고 3개 읽어 보기`,
      detail: '공고에서 요구하는 역량을 적어 봅니다.',
      reason: '현업이 무엇을 요구하는지 알면 지금 채울 빈칸이 보입니다.',
    },
    {
      kind: 'skilltree', title: '스킬트리에서 쌓인 것 확인하기',
      detail: '해 온 일이 스킬과 업적으로 정리됩니다.',
      reason: '목적까지 얼마나 왔는지 한눈에 보면서 다음 걸음을 정할 수 있습니다.',
    },
  ];
}

// AI에 보내는 내용. 이름·학번 같은 개인 정보는 넣지 않는다.
export function aiInput(profile: QuestProfile, purpose: QuestPurpose, career: Career | null, steps: PlanStep[]) {
  return {
    학과: profile.department,
    학년: profile.grade,
    목적: purpose.undecided ? '아직 정하지 못함' : purpose.statement,
    하고_싶은_이유: purpose.reason || null,
    목표_진로가_쓰는_스킬: career?.skills ?? null,
    걸음: steps.map((s, i) => ({ 번호: i + 1, 제목: s.title, 설명: s.detail })),
  };
}

export const PLAN_SYSTEM = `당신은 서일대학교 학생의 진로 준비를 돕는 학내 AI입니다.
학생의 학과, 학년, 졸업 후 진로 목적과 이미 정해진 계획 세 걸음을 받습니다.
걸음마다 "왜 이 학생에게 이 걸음이 필요한지"를 한국어 존댓말 한두 문장으로 씁니다.

지킬 것:
- 학생의 학과와 목적에 구체적으로 연결합니다. 예: 게임 기획자를 목표로 하는 학생에게 컴퓨터활용능력은 "밸런스 표를 스프레드시트로 다루기 때문"이라고 설명합니다.
- 목적은 "취업"이 아니라 "역량을 갖추는 일"로 말합니다. "취업", "합격 보장" 같은 말은 쓰지 않습니다.
- 받은 정보에 없는 사실(시험 일정, 합격률, 연봉, 회사 이름 등)은 쓰지 않습니다.
- 걸음의 제목과 순서는 바꾸지 않습니다. 이유 문장만 씁니다.
- 문장마다 ${REASON_MAX}자를 넘기지 않습니다. 이모지와 느낌표는 쓰지 않습니다.`;

// AI가 쓴 이유를 걸음에 붙인다. 개수가 맞지 않거나 비어 있으면 기본 문장을 둔다.
export function applyReasons(steps: PlanStep[], reasons: unknown): { steps: PlanStep[]; applied: boolean } {
  if (!Array.isArray(reasons) || reasons.length !== steps.length) return { steps, applied: false };
  const cleaned = reasons.map((r) => (typeof r === 'string' ? r.replace(/\s+/g, ' ').trim() : ''));
  if (cleaned.some((r) => !r || r.length > REASON_MAX * 2)) return { steps, applied: false };
  return { steps: steps.map((s, i) => ({ ...s, reason: cleaned[i] })), applied: true };
}
