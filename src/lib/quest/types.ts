// QuestAI 공통 타입과 입력 검사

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

// 로그인 뒤 어느 단계로 보낼지. 기능이 늘면 단계가 여기에 추가된다.
export type QuestStep = 'profile' | 'home';
export function nextStep(profile: QuestProfile | null): QuestStep {
  return profile ? 'home' : 'profile';
}
