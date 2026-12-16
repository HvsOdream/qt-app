// GET  /api/bank/sync — 기존 앱 데이터(주제 생성 문제·오답노트)를 과목별로 묶어 보여 준다
// POST /api/bank/sync — 고른 과목의 문항을 통합 은행으로 가져온다 (이미 가져온 행은 건너뜀)
import { NextRequest, NextResponse } from 'next/server';
import { bankAuth, serverError } from '@/lib/bank/auth';
import { planImport, rowsOf, type Incoming } from '@/lib/bank/merge';
import { normalizeAnswer } from '@/lib/bank/text';
import { cleanStr } from '@/lib/bank/validate';
import { UNCLASSIFIED } from '@/lib/bank/types';

const SOURCES = ['question_bank', 'wn_scan', 'wn_generated'];

export async function GET(req: NextRequest) {
  const auth = await bankAuth(req);
  if (!auth.ok) return auth.response;
  try {
    const [legacy, done] = await Promise.all([auth.store.legacy(), auth.store.originIds()]);
    const groups = new Map<string, { source: string; subject: string; total: number; imported: number }>();
    for (const r of legacy) {
      const subject = r.subject.trim() || UNCLASSIFIED;
      const k = `${r.source}\u0000${subject}`;
      if (!groups.has(k)) groups.set(k, { source: r.source, subject, total: 0, imported: 0 });
      const g = groups.get(k)!;
      g.total++;
      if (done.has(`${r.source}:${r.origin_id}`)) g.imported++;
    }
    return NextResponse.json({
      groups: [...groups.values()].sort((a, b) => a.subject.localeCompare(b.subject, 'ko') || a.source.localeCompare(b.source)),
    });
  } catch (e) {
    return serverError(e);
  }
}

export async function POST(req: NextRequest) {
  const auth = await bankAuth(req);
  if (!auth.ok) return auth.response;
  try {
    const body = (await req.json().catch(() => null)) as { picks?: unknown[] } | null;
    const picks = new Map<string, string>(); // source+subject → 시험명
    for (const p of Array.isArray(body?.picks) ? body!.picks : []) {
      const r = (p || {}) as Record<string, unknown>;
      const source = cleanStr(r.source, 30);
      const subject = cleanStr(r.subject, 200);
      if (!SOURCES.includes(source) || !subject) continue;
      picks.set(`${source}\u0000${subject}`, cleanStr(r.exam, 100) || subject);
    }
    if (!picks.size) return NextResponse.json({ error: '가져올 과목을 골라 주세요' }, { status: 400 });

    const [legacy, done, existing] = await Promise.all([
      auth.store.legacy(),
      auth.store.originIds(),
      auth.store.existing(),
    ]);
    const incoming: Incoming[] = [];
    let already = 0;
    for (const r of legacy) {
      const exam = picks.get(`${r.source}\u0000${r.subject.trim() || UNCLASSIFIED}`);
      if (exam === undefined || !r.body.trim()) continue;
      if (done.has(`${r.source}:${r.origin_id}`)) { already++; continue; }
      incoming.push({
        exam,
        node: r.topic.trim(),
        year: null,
        round: null,
        number: null,
        body: r.body,
        choices: r.choices,
        answer: normalizeAnswer(r.answer, r.choices),
        explanation: r.explanation,
        difficulty: r.difficulty && r.difficulty >= 1 && r.difficulty <= 5 ? r.difficulty : null,
        source: r.source,
        origin_id: r.origin_id,
      });
    }
    const plan = planImport(incoming, existing, {}, auth.userId);
    if (plan.toInsert.length) await auth.store.insert(rowsOf(plan));
    return NextResponse.json({
      inserted: plan.toInsert.length,
      already,
      skippedExact: plan.skippedExact + plan.skippedInFile,
      flaggedDup: plan.flaggedDup,
    });
  } catch (e) {
    return serverError(e);
  }
}
