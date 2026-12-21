import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// 로그인 뒤 돌아갈 수 있는 화면. 로그인을 시작한 화면이 qt_next 쿠키에 적어 둔다.
const NEXT_ALLOWED = ['/quest'];

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const type = searchParams.get('type');

  if (code) {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );

    await supabase.auth.exchangeCodeForSession(code);
  }

  // 비밀번호 재설정 플로우 → reset-password 페이지로
  if (type === 'recovery') {
    return NextResponse.redirect(`${origin}/auth/reset-password`);
  }

  // 일반 로그인 → 로그인을 시작한 화면으로, 없으면 메인으로
  const next = request.cookies.get('qt_next')?.value || '';
  if (NEXT_ALLOWED.includes(next)) {
    const res = NextResponse.redirect(`${origin}${next}`);
    res.cookies.delete('qt_next');
    return res;
  }
  return NextResponse.redirect(origin);
}
