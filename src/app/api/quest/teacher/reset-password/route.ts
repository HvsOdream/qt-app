// POST /api/quest/teacher/reset-password — 교수자가 자기 과정 학생의 비밀번호를 임시 비밀번호로 바꾼다.
// 학번 계정은 메일이 없어 학생이 스스로 재설정할 수 없다. 임시 비밀번호는 이 응답에서 한 번만 보여 준다.
import { NextRequest, NextResponse } from 'next/server';
import { randomInt } from 'crypto';
import { getAuthUser, isTeacher } from '@/lib/teacher';
import { cleanStudentNo, isStudentNo, tempPassword } from '@/lib/quest/account';
import { serverError } from '@/lib/quest/auth';

export async function POST(req: NextRequest) {
  const { user, supabase } = await getAuthUser(req);
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다' }, { status: 401 });
  if (!isTeacher(user)) return NextResponse.json({ error: '교수자 계정이 아닙니다' }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as { student_no?: unknown };
  const studentNo = cleanStudentNo(body.student_no);
  if (!isStudentNo(studentNo)) return NextResponse.json({ error: '학번을 숫자로 적어 주세요' }, { status: 400 });

  try {
    const notMine = NextResponse.json({ error: '내 과정에 참여한 학생 중에 그 학번이 없어요' }, { status: 404 });
    const { data: student, error: e0 } = await supabase
      .from('quest_students').select('user_id').eq('student_no', studentNo).maybeSingle();
    if (e0) throw new Error(e0.message);
    if (!student) return notMine;

    // 내가 만든 과정에 참여한 학생만 바꿀 수 있다
    const { data: tracks, error: e1 } = await supabase.from('tracks').select('id').eq('owner_id', user.id);
    if (e1) throw new Error(e1.message);
    const ids = (tracks || []).map((t) => t.id);
    if (!ids.length) return notMine;
    const { data: member, error: e2 } = await supabase
      .from('track_members').select('track_id').eq('user_id', student.user_id).in('track_id', ids).limit(1);
    if (e2) throw new Error(e2.message);
    if (!member?.length) return notMine;

    const password = tempPassword((max) => randomInt(0, max));
    const { error } = await supabase.auth.admin.updateUserById(student.user_id, { password });
    if (error) throw new Error(error.message);
    return NextResponse.json({ student_no: studentNo, password });
  } catch (e) {
    return serverError(e);
  }
}
