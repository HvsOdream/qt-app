// POST /api/quest/join — 참여 코드 + 학번 + 비밀번호로 학생 계정을 만들고 과정에 참여시킨다.
// 로그인은 이 응답을 받은 화면이 학번 + 비밀번호로 이어서 한다.
import { NextRequest, NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase';
import { joinWithCode, parseJoin, studentEmail, type AccountDeps } from '@/lib/quest/account';
import { serverError } from '@/lib/quest/auth';
import { isQuestDevMode } from '@/lib/quest/store';

function supabaseDeps(): AccountDeps {
  const db = getServiceClient();
  return {
    async findTrack(code) {
      const { data, error } = await db.from('tracks').select('id, name').eq('join_code', code).maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },
    async createStudent(studentNo, password) {
      const { data: taken, error: e0 } = await db
        .from('quest_students').select('student_no').eq('student_no', studentNo).maybeSingle();
      if (e0) throw new Error(e0.message);
      if (taken) return 'exists';
      const { data, error } = await db.auth.admin.createUser({
        email: studentEmail(studentNo), password, email_confirm: true, user_metadata: { student_no: studentNo },
      });
      if (error || !data.user) {
        if (/already|registered|exists/i.test(error?.message || '')) return 'exists';
        throw new Error(error?.message || '계정을 만들지 못했습니다');
      }
      const { error: e1 } = await db.from('quest_students').insert({ student_no: studentNo, user_id: data.user.id });
      if (e1) {
        // 연결을 남기지 못했으면 계정도 되돌려, 같은 학번으로 다시 가입할 수 있게 한다
        await db.auth.admin.deleteUser(data.user.id);
        throw new Error(e1.message);
      }
      return { userId: data.user.id };
    },
    async addMember(trackId, userId) {
      const { error } = await db
        .from('track_members')
        .upsert({ track_id: trackId, user_id: userId }, { onConflict: 'track_id,user_id', ignoreDuplicates: true });
      if (error) throw new Error(error.message);
    },
  };
}

export async function POST(req: NextRequest) {
  const parsed = parseJoin(await req.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  if (isQuestDevMode()) return NextResponse.json({ error: '개발 모드에서는 가입 없이 바로 들어갑니다' }, { status: 400 });
  try {
    const result = await joinWithCode(supabaseDeps(), parsed.value);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ track: result.track });
  } catch (e) {
    return serverError(e);
  }
}
