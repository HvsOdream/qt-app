// GET /api/bank/export?exam=&format=json|csv&scope=approved|all — QuestAI questions 스키마로 내려받기
import { NextRequest, NextResponse } from 'next/server';
import { bankAuth, serverError } from '@/lib/bank/auth';
import { buildExport, toCsv } from '@/lib/bank/export';
import type { BankItem } from '@/lib/bank/types';

export async function GET(req: NextRequest) {
  const auth = await bankAuth(req);
  if (!auth.ok) return auth.response;
  try {
    const p = new URL(req.url).searchParams;
    const exam = p.get('exam') || undefined;
    const format = p.get('format') === 'csv' ? 'csv' : 'json';
    const approvedOnly = p.get('scope') !== 'all';

    const items: BankItem[] = [];
    for (let offset = 0; ; offset += 200) {
      const page = await auth.store.list({
        exam,
        status: approvedOnly ? 'approved' : undefined,
        limit: 200,
        offset,
        order: 'recent',
      });
      items.push(...page.items);
      if (items.length >= page.total || page.items.length === 0) break;
    }
    // 전체 내보내기에서도 폐기 문항은 뺀다
    const exp = buildExport(items.filter((i) => i.status !== 'discarded'));
    const day = new Date().toISOString().slice(0, 10);
    const name = encodeURIComponent(`questai_${exam || '전체'}_${day}.${format}`);
    const headers = {
      'Content-Type': format === 'csv' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename*=UTF-8''${name}`,
      'X-Question-Count': String(exp.questions.length),
      'Cache-Control': 'no-store',
    };
    return new NextResponse(format === 'csv' ? toCsv(exp) : JSON.stringify(exp, null, 2), { headers });
  } catch (e) {
    return serverError(e);
  }
}
