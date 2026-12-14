import { NextRequest, NextResponse } from 'next/server';
import { getLiveSupabaseAdmin } from '@/lib/data';
import { getDemoDb, hashPassword, saveDemoDb } from '@/lib/demo-store';

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body.email || '').trim().toLowerCase();
    const fullName = String(body.full_name || '').trim();
    const newPassword = String(body.new_password || '');

    if (!email || !fullName || newPassword.length < 8) {
      return NextResponse.json(
        { error: 'Email, registered full name, and a new password (at least 8 characters) are required.' },
        { status: 400 }
      );
    }

    const admin = getLiveSupabaseAdmin();
    if (admin) {
      const { data: appUser, error: lookupErr } = await admin
        .from('users')
        .select('user_id, auth_user_id, role_id, full_name, email, status')
        .eq('org_id', 'ORG-001')
        .ilike('email', email)
        .maybeSingle();

      if (lookupErr) {
        return NextResponse.json({ error: lookupErr.message }, { status: 500 });
      }

      if (!appUser) {
        return NextResponse.json(
          { error: 'No matching customer account found. Please check your email and registered full name.' },
          { status: 404 }
        );
      }

      if (appUser.role_id !== 'ROL-006') {
        return NextResponse.json(
          { error: 'Self-service password reset is only available for customer accounts. Please contact your Org Manager.' },
          { status: 403 }
        );
      }

      if (appUser.status !== 'Active') {
        return NextResponse.json(
          { error: 'This customer account is Inactive and cannot be reset.' },
          { status: 403 }
        );
      }

      if (normalizeName(String(appUser.full_name || '')) !== normalizeName(fullName)) {
        return NextResponse.json(
          { error: 'The full name does not match our records for this email.' },
          { status: 400 }
        );
      }

      let authUserId = appUser.auth_user_id as string | null;

      if (!authUserId) {
        const { data: listData } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
        const matchedAuth = listData?.users?.find(
          (u) => (u.email || '').toLowerCase() === email
        );
        if (matchedAuth) {
          authUserId = matchedAuth.id;
          await admin.from('users').update({ auth_user_id: authUserId }).eq('user_id', appUser.user_id);
        }
      }

      if (authUserId) {
        const { error: updErr } = await admin.auth.admin.updateUserById(authUserId, {
          password: newPassword,
        });
        if (updErr) {
          return NextResponse.json({ error: updErr.message || 'Could not update password.' }, { status: 500 });
        }
      } else {
        const { data: created, error: createErr } = await admin.auth.admin.createUser({
          email,
          password: newPassword,
          email_confirm: true,
        });
        if (createErr || !created.user) {
          return NextResponse.json({ error: createErr?.message || 'Could not update password.' }, { status: 500 });
        }
        await admin.from('users').update({ auth_user_id: created.user.id }).eq('user_id', appUser.user_id);
      }

      await admin
        .from('users')
        .update({ must_change_password: false })
        .eq('user_id', appUser.user_id);

      return NextResponse.json({
        message: 'Password updated! You can now sign in with your new password.',
      });
    }

    const db = getDemoDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user) {
      return NextResponse.json(
        { error: 'No matching customer account found. Please check your email and registered full name.' },
        { status: 404 }
      );
    }
    if (user.role_id !== 'ROL-006') {
      return NextResponse.json(
        { error: 'Self-service password reset is only available for customer accounts. Please contact your Org Manager.' },
        { status: 403 }
      );
    }
    if (user.status !== 'Active') {
      return NextResponse.json(
        { error: 'This customer account is Inactive and cannot be reset.' },
        { status: 403 }
      );
    }
    if (normalizeName(user.full_name) !== normalizeName(fullName)) {
      return NextResponse.json(
        { error: 'The full name does not match our records for this email.' },
        { status: 400 }
      );
    }

    user.password_hash = hashPassword(newPassword);
    user.must_change_password = false;
    saveDemoDb(db);

    return NextResponse.json({
      message: 'Password updated! You can now sign in with your new password.',
    });
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
}
