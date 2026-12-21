// 학번 계정: 학생은 참여 코드 + 학번 + 비밀번호로 가입하고, 학번 + 비밀번호로 로그인한다.
// 이메일을 받지 않으므로 로그인 계정에는 메일을 보내지 않는 내부 주소를 쓴다.

export const STUDENT_EMAIL_DOMAIN = 'quest.bloomlens.invalid';
export const PASSWORD_MIN = 6;

// 학번은 숫자만 받는다. 자릿수는 학교 학번 체계를 확인하면 좁힌다.
const STUDENT_NO = /^\d{6,12}$/;

export function cleanStudentNo(v: unknown): string {
  return typeof v === 'string' || typeof v === 'number' ? String(v).replace(/[\s-]/g, '') : '';
}
export const isStudentNo = (v: string) => STUDENT_NO.test(v);
export const studentEmail = (studentNo: string) => `s${studentNo}@${STUDENT_EMAIL_DOMAIN}`;

// 로그인 주소에서 학번을 되찾는다. 학번 계정이 아니면 null.
export function studentNoOf(email: string | null | undefined): string | null {
  const m = (email || '').toLowerCase().match(/^s(\d+)@(.+)$/);
  return m && m[2] === STUDENT_EMAIL_DOMAIN ? m[1] : null;
}

export interface JoinInput {
  code: string;
  studentNo: string;
  password: string;
}

export function parseJoin(raw: unknown): { ok: true; value: JoinInput } | { ok: false; error: string } {
  const body = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
  const studentNo = cleanStudentNo(body.student_no);
  const password = typeof body.password === 'string' ? body.password : '';
  if (!code) return { ok: false, error: '참여 코드를 입력해 주세요' };
  if (!studentNo) return { ok: false, error: '학번을 입력해 주세요' };
  if (!isStudentNo(studentNo)) return { ok: false, error: '학번은 숫자로만 적어 주세요' };
  if (password.length < PASSWORD_MIN) return { ok: false, error: `비밀번호는 ${PASSWORD_MIN}자 이상으로 정해 주세요` };
  return { ok: true, value: { code, studentNo, password } };
}

// 가입에 필요한 바깥 일. 운영은 Supabase, 테스트는 가짜로 채운다.
export interface AccountDeps {
  findTrack(code: string): Promise<{ id: string; name: string } | null>;
  // 이미 있는 학번이면 'exists'
  createStudent(studentNo: string, password: string): Promise<{ userId: string } | 'exists'>;
  addMember(trackId: string, userId: string): Promise<void>;
}

export type JoinResult =
  | { ok: true; track: { id: string; name: string } }
  | { ok: false; status: number; error: string };

export async function joinWithCode(deps: AccountDeps, input: JoinInput): Promise<JoinResult> {
  const track = await deps.findTrack(input.code);
  // 코드가 맞을 때만 계정을 만든다 (코드 없이 아무나 가입하지 못하게)
  if (!track) return { ok: false, status: 404, error: '참여 코드를 찾을 수 없어요. 교수님께 받은 코드를 다시 확인해 주세요' };
  const made = await deps.createStudent(input.studentNo, input.password);
  if (made === 'exists') return { ok: false, status: 409, error: '이미 가입한 학번이에요. 로그인해 주세요' };
  await deps.addMember(track.id, made.userId);
  return { ok: true, track };
}

// 교수자가 학생 비밀번호를 다시 정해 줄 때 쓰는 임시 비밀번호 (헷갈리는 글자 제외)
export function tempPassword(random: (max: number) => number): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 8; i += 1) out += chars[random(chars.length)];
  return out;
}
