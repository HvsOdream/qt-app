// PATCH /api/bank/[id] — 문항 한 건 고치기·상태 바꾸기·중복 의심 해제
import { NextRequest, NextResponse } from 'next/server';
import { bankAuth, serverError } from '@/lib/bank/auth';
import { hashOf } from '@/lib/bank/merge';
import type { BankPatch } from '@/lib/bank/store';
import { blockingIssues, normalizeAnswer } from '@/lib/bank/text';
import { cleanChoices, cleanStr, intOrNull, isStatus } from '@/lib/bank/validate';

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await bankAuth(req);
  if (!auth.ok) return auth.response;
  try {
    const { id } = await ctx.params;
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return NextResponse.json({ error: '바꿀 내용이 없습니다' }, { status: 400 });
    const current = await auth.store.get(id);
    if (!current) return NextResponse.json({ error: '문항을 찾지 못했습니다' }, { status: 404 });

    const patch: BankPatch = {};
    if ('exam' in body) patch.exam = cleanStr(body.exam, 100) || current.exam;
    if ('node' in body) patch.node = cleanStr(body.node, 100) || current.node;
    if ('year' in body) patch.year = intOrNull(body.year, 1950, 2100);
    if ('round' in body) patch.round = intOrNull(body.round, 1, 99);
    if ('number' in body) patch.number = intOrNull(body.number, 1, 999);
    if ('body' in body) {
      const text = cleanStr(body.body, 8000);
      if (!text) return NextResponse.json({ error: '문제 본문을 비울 수 없습니다' }, { status: 400 });
      patch.body = text;
    }
    if ('choices' in body) patch.choices = cleanChoices(body.choices);
    if ('explanation' in body) patch.explanation = cleanStr(body.explanation, 8000) || null;
    if ('difficulty' in body) patch.difficulty = intOrNull(body.difficulty, 1, 5) ?? current.difficulty;
    if ('answer' in body || 'choices' in body) {
      const choices = patch.choices ?? current.choices;
      patch.answer = normalizeAnswer(cleanStr('answer' in body ? body.answer : current.answer, 2000), choices);
    }
    if (body.notDuplicate === true) patch.duplicate_of = null;

    const next = { ...current, ...patch };
    if (patch.body !== undefined || patch.choices !== undefined) {
      const hash = hashOf(next.body, next.choices);
      if (hash !== current.body_hash) {
        const clash = (await auth.store.existing()).find((e) => e.body_hash === hash && e.id !== id);
        if (clash) {
          return NextResponse.json(
            { error: '고친 내용과 완전히 같은 문항이 이미 있습니다. 이 문항은 폐기해 주세요.' },
            { status: 409 },
          );
        }
        patch.body_hash = hash;
      }
    }

    if ('status' in body) {
      if (!isStatus(body.status)) return NextResponse.json({ error: '알 수 없는 상태입니다' }, { status: 400 });
      if (body.status === 'approved') {
        const issues = blockingIssues(next);
        if (issues.length) {
          return NextResponse.json({ error: `승인할 수 없습니다: ${issues.join(', ')}` }, { status: 422 });
        }
      }
      patch.status = body.status;
      patch.reviewed_by = body.status === 'pending' ? null : auth.userId;
      patch.reviewed_at = body.status === 'pending' ? null : new Date().toISOString();
    }

    if (Object.keys(patch).length === 0) return NextResponse.json({ error: '바꿀 내용이 없습니다' }, { status: 400 });
    const item = await auth.store.update(id, patch);
    return NextResponse.json({ item });
  } catch (e) {
    return serverError(e);
  }
}
