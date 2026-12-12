import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getDemoDb, hashPassword, saveDemoDb } from '@/lib/demo-store';
import { createAdminSupabase, isServerSupabaseConfigured } from '@/lib/supabase/server';

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json();
  const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : user.full_name;
  const contactNo = typeof body.contact_no === 'string' ? body.contact_no.trim() : user.contact_no;
  const avatarUrl =
    body.avatar_url === null
      ? null
      : typeof body.avatar_url === 'string'
      ? body.avatar_url.trim() || null
      : user.avatar_url ?? null;
  const newPassword = typeof body.password === 'string' ? body.password : '';

  if (!fullName) {
    return NextResponse.json({ error: 'Full name is required.' }, { status: 400 });
  }
  if (newPassword && newPassword.length < 8) {
    return NextResponse.json({ error: 'Password must be at least 8 characters.' }, { status: 400 });
  }

  if (isServerSupabaseConfigured() && createAdminSupabase()) {
    const admin = createAdminSupabase()!;
    await admin
      .from('users')
      .update({ full_name: fullName, contact_no: contactNo || null, avatar_url: avatarUrl })
      .eq('user_id', user.user_id);

    if (user.role_id === 'ROL-006') {
      await admin
        .from('customers')
        .update({ full_name: fullName, contact_no: contactNo || null })
        .eq('user_id', user.user_id);
    }

    return NextResponse.json({ ok: true });
  }

  const db = getDemoDb();
  const target = db.users.find((u) => u.user_id === user.user_id);
  if (!target) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  target.full_name = fullName;
  target.contact_no = contactNo || null;
  target.avatar_url = avatarUrl;
  if (newPassword) {
    target.password_hash = hashPassword(newPassword);
  }

  const cust = db.customers.find((c) => c.user_id === user.user_id);
  if (cust) {
    cust.full_name = fullName;
    cust.contact_no = contactNo || null;
  }

  saveDemoDb(db);
  return NextResponse.json({ ok: true });
}
