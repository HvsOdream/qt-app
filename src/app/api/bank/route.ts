// GET   /api/bank — 통합 은행 문항 목록 (필터·검색·검수 순서)
// POST  /api/bank — 기출 문항 가져오기 (완전 중복은 건너뛰고, 비슷한 문항은 중복 의심 표시)
// PATCH /api/bank — 여러 문항 상태 한꺼번에 바꾸기
import { NextRequest, NextResponse } from 'next/server';
import { bankAuth, serverError } from '@/lib/bank/auth';
import { planImport, rowsOf, type Incoming } from '@/lib/bank/merge';
import { blockingIssues } from '@/lib/bank/text';
import { cleanRow, cleanStr, intOrNull, isStatus, MAX_IMPORT_ROWS } from '@/lib/bank/validate';

export async function GET(req: NextRequest) {
  const auth = await bankAuth(req);
  if (!auth.ok) return auth.response;
  try {
    const p = new URL(req.url).searchParams;
    const status = p.get('status');
    const { items, total } = await auth.store.list({
      exam: p.get('exam') || undefined,
      node: p.get('node') || undefined,
      status: isStatus(status) ? status : undefined,
      dupOnly: p.get('dup') === '1',
      q: (p.get('q') || '').trim() || undefined,
      limit: intOrNull(p.get('limit'), 1, 200) ?? 50,
      offset: intOrNull(p.get('offset'), 0, 1_000_000) ?? 0,
      order: p.get('order') === 'review' ? 'review' : 'recent',
    });
    // 중복 의심 문항은 비교 대상 원문을 함께 보낸다
    const dupIds = [...new Set(items.map((i) => i.duplicate_of).filter((x): x is string => !!x))];
    const originals = dupIds.length ? await auth.store.getMany(dupIds) : [];
    return NextResponse.json({ items, total, originals });
  } catch (e) {
    return serverError(e);
  }
}

export async function POST(req: NextRequest) {
  const auth = await bankAuth(req);
  if (!auth.ok) return auth.response;
  try {
    const body = (await req.json().catch(() => null)) as {
      rows?: unknown[];
      defaults?: Record<string, unknown>;
      dryRun?: boolean;
    } | null;
    if (!body || !Array.isArray(body.rows) || body.rows.length === 0) {
      return NextResponse.json({ error: '가져올 문항이 없습니다' }, { status: 400 });
    }
    if (body.rows.length > MAX_IMPORT_ROWS) {
      return NextResponse.json(
        { error: `한 번에 ${MAX_IMPORT_ROWS.toLocaleString()}문항까지 가져올 수 있습니다. 파일을 나눠 주세요.` },
        { status: 400 },
      );
    }
    const rows: Incoming[] = [];
    let invalid = 0;
    for (const r of body.rows) {
      const row = cleanRow(r);
      if (row) rows.push({ ...row, source: 'upload' });
      else invalid++;
    }
    const d = body.defaults || {};
    const plan = planImport(
      rows,
      await auth.store.existing(),
      {
        exam: cleanStr(d.exam, 100),
        node: cleanStr(d.node, 100),
        year: intOrNull(d.year, 1950, 2100),
        round: intOrNull(d.round, 1, 99),
      },
      auth.userId,
    );
    const needsCheck = plan.toInsert.filter((it) => blockingIssues(it).length > 0).length;
    if (!body.dryRun && plan.toInsert.length) {
      await auth.store.insert(rowsOf(plan));
    }
    return NextResponse.json({
      dryRun: !!body.dryRun,
      received: body.rows.length,
      inserted: plan.toInsert.length,
      skippedExact: plan.skippedExact,
      skippedInFile: plan.skippedInFile,
      flaggedDup: plan.flaggedDup,
      needsCheck,
      invalid,
    });
  } catch (e) {
    return serverError(e);
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await bankAuth(req);
  if (!auth.ok) return auth.response;
  try {
    const body = (await req.json().catch(() => null)) as { ids?: unknown; status?: unknown } | null;
    const ids = Array.isArray(body?.ids) ? body!.ids.filter((x): x is string => typeof x === 'string').slice(0, 1000) : [];
    if (!ids.length || !isStatus(body?.status)) {
      return NextResponse.json({ error: '문항과 바꿀 상태를 지정해 주세요' }, { status: 400 });
    }
    const status = body!.status;
    let target = ids;
    let blocked = 0;
    if (status === 'approved') {
      // 본문·정답에 문제가 있는 문항은 한꺼번에 승인하지 않는다
      const items = await auth.store.getMany(ids);
      target = items.filter((it) => blockingIssues(it).length === 0).map((it) => it.id);
      blocked = ids.length - target.length;
    }
    const reviewed = status === 'pending'
      ? { reviewed_by: null, reviewed_at: null }
      : { reviewed_by: auth.userId, reviewed_at: new Date().toISOString() };
    const updated = target.length ? await auth.store.updateMany(target, { status, ...reviewed }) : 0;
    return NextResponse.json({ updated, blocked });
  } catch (e) {
    return serverError(e);
  }
}
