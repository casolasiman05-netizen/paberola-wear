import { NextRequest, NextResponse } from 'next/server';
import { getLiveSupabaseAdmin, nextSupabasePrefixedId } from '@/lib/data';
import { getDemoDb, hashPassword, nextPrefixedId, saveDemoDb } from '@/lib/demo-store';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const fullName = String(body.full_name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const contactNo = String(body.contact_no || '').trim();
    const password = String(body.password || '');

    if (!fullName || !email || password.length < 8) {
      return NextResponse.json(
        { error: 'Full name, valid email, and password (at least 8 characters) are required.' },
        { status: 400 }
      );
    }

    const admin = getLiveSupabaseAdmin();
    if (admin) {
      const { data: existing } = await admin.from('users').select('user_id').eq('email', email).maybeSingle();
      if (existing) {
        return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });
      }

      const { data: authRes, error: authErr } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (authErr || !authRes.user) {
        return NextResponse.json({ error: authErr?.message || 'Could not register user.' }, { status: 400 });
      }

      const userId = await nextSupabasePrefixedId(admin, 'users', 'user_id', 'USR-');
      const customerId = await nextSupabasePrefixedId(admin, 'customers', 'customer_id', 'CLO-CUS-');

      const { error: uErr } = await admin.from('users').insert({
        user_id: userId,
        auth_user_id: authRes.user.id,
        org_id: 'ORG-001',
        branch_id: null,
        role_id: 'ROL-006',
        full_name: fullName,
        email,
        contact_no: contactNo || null,
        must_change_password: false,
        status: 'Active',
      });
      if (uErr) return NextResponse.json({ error: uErr.message }, { status: 500 });

      const { error: cErr } = await admin.from('customers').insert({
        customer_id: customerId,
        org_id: 'ORG-001',
        user_id: userId,
        full_name: fullName,
        contact_no: contactNo || null,
        email,
        status: 'Active',
      });
      if (cErr) return NextResponse.json({ error: cErr.message }, { status: 500 });

      return NextResponse.json({ message: 'Account created! You can now sign in.' }, { status: 201 });
    }

    const db = getDemoDb();
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });
    }

    const userId = nextPrefixedId('USR-', db.users.map((u) => u.user_id), 1000);
    const customerId = nextPrefixedId('CLO-CUS-', db.customers.map((c) => c.customer_id), 1);
    const now = new Date().toISOString();

    db.users.push({
      user_id: userId,
      org_id: 'ORG-001',
      branch_id: null,
      role_id: 'ROL-006',
      full_name: fullName,
      email,
      contact_no: contactNo || null,
      must_change_password: false,
      status: 'Active',
      created_at: now,
      password_hash: hashPassword(password),
    });

    db.customers.push({
      customer_id: customerId,
      org_id: 'ORG-001',
      user_id: userId,
      full_name: fullName,
      contact_no: contactNo || null,
      email,
      status: 'Active',
    });

    saveDemoDb(db);
    return NextResponse.json({ message: 'Account created! You can now sign in.' }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
}
