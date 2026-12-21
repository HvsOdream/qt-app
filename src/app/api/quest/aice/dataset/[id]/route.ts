// GET /api/quest/aice/dataset/:id — 실습 데이터(설명, 열, 행). 종속변수 표시는 빼고 준다.
import { NextRequest, NextResponse } from 'next/server';
import { questAuth } from '@/lib/quest/auth';
import { datasetById } from '@/lib/quest/aice/datasets';
import { datasetView } from '@/lib/quest/aice/view';

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await questAuth(req);
  if (!auth.ok) return auth.response;
  const d = datasetById((await ctx.params).id);
  if (!d) return NextResponse.json({ error: '없는 데이터입니다' }, { status: 404 });
  return NextResponse.json({ dataset: datasetView(d) });
}
