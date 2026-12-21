// POST /api/quest/aice/answer { question_id, answer } — 채점하고 정복 기록을 갱신한다.
// 채점은 서버에서만 한다. 정답과 풀이는 답을 낸 뒤에 돌려준다.
import { NextRequest, NextResponse } from 'next/server';
import { questAuth, serverError } from '@/lib/quest/auth';
import { applyAnswer, emptyProgress, isCorrect, questionById } from '@/lib/quest/aice/questions';
import { AICE_TRACK, stateOf } from '@/lib/quest/aice/view';

export async function POST(req: NextRequest) {
  const auth = await questAuth(req);
  if (!auth.ok) return auth.response;
  try {
    const body = await req.json().catch(() => ({}));
    const q = typeof body.question_id === 'string' ? questionById(body.question_id) : null;
    if (!q) return NextResponse.json({ error: '없는 문제입니다' }, { status: 400 });
    const given = typeof body.answer === 'string' || typeof body.answer === 'number' ? String(body.answer).trim() : '';
    if (!given) return NextResponse.json({ error: '답을 적어 주세요' }, { status: 400 });

    const all = await auth.store.getSkillProgress(auth.userId, AICE_TRACK);
    const before = all[q.skill] ?? emptyProgress();
    const correct = isCorrect(q, given);
    const after = applyAnswer(before, q.dataset, correct, new Date().toISOString());
    await auth.store.saveSkillProgress(auth.userId, AICE_TRACK, q.skill, after);

    return NextResponse.json({
      correct, answer: q.answer, explain: q.explain,
      just_mastered: !before.mastered_at && !!after.mastered_at,
      ...stateOf({ ...all, [q.skill]: after }),
    });
  } catch (e) {
    return serverError(e);
  }
}
