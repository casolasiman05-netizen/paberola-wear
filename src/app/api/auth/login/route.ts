import { NextRequest, NextResponse } from 'next/server';
import { getDemoDb, hashPassword } from '@/lib/demo-store';
import { setSessionCookie } from '@/lib/auth';
import { getRoleLandingPath, type RoleId } from '@/lib/types';
import { createAdminSupabase, createServerSupabase, isServerSupabaseConfigured } from '@/lib/supabase/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
    }

    if (isServerSupabaseConfigured() && createAdminSupabase()) {
      const supabase = await createServerSupabase();
      const admin = createAdminSupabase()!;
      const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({ email, password });

      if (authErr || !authData.user) {
        return NextResponse.json({ error: 'Wrong email or password. Try again.' }, { status: 401 });
      }

      const { data: appUser } = await admin
        .from('users')
        .select('*')
        .eq('email', email)
        .eq('org_id', 'ORG-001')
        .maybeSingle();

      if (!appUser || (appUser.role_id as string) === 'ROL-001') {
        return NextResponse.json({ error: 'Account not found in ORG-001.' }, { status: 403 });
      }

      if (appUser.status !== 'Active') {
        return NextResponse.json({ error: 'Your account is Inactive. Please contact your Org Manager.' }, { status: 403 });
      }

      await setSessionCookie(appUser.user_id);
      return NextResponse.json({
        user: appUser,
        redirectTo: getRoleLandingPath(appUser.role_id as RoleId),
      });
    }

    const db = getDemoDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user || user.password_hash !== hashPassword(password)) {
      return NextResponse.json({ error: 'Wrong email or password. Try again.' }, { status: 401 });
    }

    if (user.status !== 'Active') {
      return NextResponse.json({ error: 'Your account is Inactive. Please contact your Org Manager.' }, { status: 403 });
    }

    await setSessionCookie(user.user_id);
    const { password_hash: _pw, ...safeUser } = user;
    void _pw;
    return NextResponse.json({
      user: safeUser,
      redirectTo: getRoleLandingPath(user.role_id),
    });
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
}
