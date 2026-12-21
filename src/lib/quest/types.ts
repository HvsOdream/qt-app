// QuestAI 공통 타입과 입력 검사
import { statementOf, type Career } from './careers';

export type CareerClarity = 'decided' | 'exploring' | 'unknown';
export type QuestRole = 'student' | 'teacher';

export const CLARITY_LABEL: Record<CareerClarity, string> = {
  decided: '하고 싶은 일이 정해져 있어요',
  exploring: '몇 가지를 두고 고민 중이에요',
  unknown: '아직 모르겠어요',
};

export const GRADES = [1, 2, 3, 4] as const;

// 학과 입력의 자동 완성 후보. 목록에 없는 학과는 직접 입력한다.
// 학교의 공식 학과 목록을 받으면 여기를 채운다.
export const DEPARTMENT_HINTS: string[] = ['AI게임융합학과'];

export interface QuestProfile {
  user_id: string;
  name: string;
  department: string;
  grade: number;
  career_clarity: CareerClarity;
  created_at: string;
  updated_at: string;
}

export type ProfileInput = Pick<QuestProfile, 'name' | 'department' | 'grade' | 'career_clarity'>;

export const NAME_MAX = 20;
export const DEPARTMENT_MAX = 30;

const clean = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

// 프로필 입력을 다듬고 검사한다. 문제가 있으면 사용자에게 보여 줄 문장을 돌려준다.
export function parseProfile(raw: unknown): { ok: true; value: ProfileInput } | { ok: false; error: string } {
  const body = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const name = clean(body.name);
  const department = clean(body.department);
  const grade = typeof body.grade === 'number' ? body.grade : Number(body.grade);
  const clarity = body.career_clarity;

  if (!name) return { ok: false, error: '이름을 입력해 주세요' };
  if (name.length > NAME_MAX) return { ok: false, error: `이름은 ${NAME_MAX}자까지 쓸 수 있어요` };
  if (!department) return { ok: false, error: '학과를 입력해 주세요' };
  if (department.length > DEPARTMENT_MAX) return { ok: false, error: `학과는 ${DEPARTMENT_MAX}자까지 쓸 수 있어요` };
  if (!GRADES.includes(grade as (typeof GRADES)[number])) return { ok: false, error: '학년을 골라 주세요' };
  if (clarity !== 'decided' && clarity !== 'exploring' && clarity !== 'unknown') {
    return { ok: false, error: '진로 고민 정도를 골라 주세요' };
  }
  return { ok: true, value: { name, department, grade, career_clarity: clarity } };
}

// ─── 진로 목적 ───
export interface QuestPurpose {
  user_id: string;
  undecided: boolean;          // "아직 모르겠어요"로 넘어간 경우
  career_id: string | null;    // 학과 선택지에서 골랐으면 그 id, 직접 적었으면 null
  career_name: string | null;
  statement: string | null;    // 목적 한 줄: "게임 기획자의 역량 갖추기"
  reason: string | null;       // 하고 싶은 이유 (선택)
  updated_at: string;
}

export type PurposeInput = Omit<QuestPurpose, 'user_id' | 'updated_at'>;

export const CAREER_NAME_MAX = 30;
export const STATEMENT_MAX = 40;
export const REASON_MAX = 200;

// 목적 입력을 다듬고 검사한다. careers는 그 학생 학과의 진로 선택지다.
export function parsePurpose(
  raw: unknown,
  careers: Career[],
): { ok: true; value: PurposeInput } | { ok: false; error: string } {
  const body = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (body.undecided === true) {
    return { ok: true, value: { undecided: true, career_id: null, career_name: null, statement: null, reason: null } };
  }
  let careerId: string | null = null;
  let careerName = clean(body.career_name);
  if (typeof body.career_id === 'string' && body.career_id) {
    const career = careers.find((c) => c.id === body.career_id);
    if (!career) return { ok: false, error: '고른 진로를 찾을 수 없어요. 다시 골라 주세요' };
    careerId = career.id;
    careerName = career.short;
  }
  if (!careerName) return { ok: false, error: '진로를 고르거나 직접 적어 주세요' };
  if (careerName.length > CAREER_NAME_MAX) return { ok: false, error: `진로는 ${CAREER_NAME_MAX}자까지 쓸 수 있어요` };
  const statement = clean(body.statement) || statementOf(careerName);
  if (statement.length > STATEMENT_MAX) return { ok: false, error: `목적 한 줄은 ${STATEMENT_MAX}자까지 쓸 수 있어요` };
  const reason = clean(body.reason);
  if (reason.length > REASON_MAX) return { ok: false, error: `이유는 ${REASON_MAX}자까지 쓸 수 있어요` };
  return {
    ok: true,
    value: { undecided: false, career_id: careerId, career_name: careerName, statement, reason: reason || null },
  };
}

// 로그인 뒤 어느 단계로 보낼지. 기능이 늘면 단계가 여기에 추가된다.
export type QuestStep = 'profile' | 'purpose' | 'home';
export function nextStep(profile: QuestProfile | null, purpose: QuestPurpose | null): QuestStep {
  if (!profile) return 'profile';
  return purpose ? 'home' : 'purpose';
}
