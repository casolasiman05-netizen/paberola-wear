import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getLiveSupabaseAdmin, nextSupabasePrefixedId } from '@/lib/data';
import { getDemoDb, hashPassword, nextPrefixedId, saveDemoDb } from '@/lib/demo-store';
import type { RoleId } from '@/lib/types';

const ALLOWED_ROLES: RoleId[] = ['ROL-002', 'ROL-003', 'ROL-004', 'ROL-005', 'ROL-006'];

export async function POST(req: NextRequest) {
  const actor = await requireRole(['ROL-002']);
  if (!actor) {
    return NextResponse.json({ error: 'Only Org Manager (ROL-002) can create users.' }, { status: 403 });
  }

  const body = await req.json();
  const fullName = String(body.full_name || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const roleId = String(body.role_id || 'ROL-003') as RoleId;
  const branchId = body.branch_id ? String(body.branch_id) : null;
  const contactNo = String(body.contact_no || '').trim();

  if (!fullName || !email || password.length < 8) {
    return NextResponse.json(
      { error: 'Full name, valid email, and password (at least 8 characters) are required.' },
      { status: 400 }
    );
  }
  if (!ALLOWED_ROLES.includes(roleId)) {
    return NextResponse.json({ error: 'Invalid role_id. ROL-001 is prohibited.' }, { status: 400 });
  }
  if ((roleId === 'ROL-003' || roleId === 'ROL-004') && !branchId) {
    return NextResponse.json({ error: 'Staff and Cashier accounts must be assigned to a branch.' }, { status: 400 });
  }

  const now = new Date().toISOString();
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
      return NextResponse.json({ error: authErr?.message || 'Could not create auth account.' }, { status: 400 });
    }

    const userId = await nextSupabasePrefixedId(admin, 'users', 'user_id', 'USR-');
    const newUser = {
      user_id: userId,
      auth_user_id: authRes.user.id,
      org_id: 'ORG-001' as const,
      branch_id: roleId === 'ROL-003' || roleId === 'ROL-004' ? branchId : null,
      role_id: roleId,
      full_name: fullName,
      email,
      contact_no: contactNo || null,
      must_change_password: false,
      status: 'Active' as const,
      created_at: now,
    };

    const { error: uErr } = await admin.from('users').insert(newUser);
    if (uErr) return NextResponse.json({ error: uErr.message }, { status: 500 });

    if (roleId === 'ROL-005') {
      const supId = await nextSupabasePrefixedId(admin, 'suppliers', 'supplier_id', 'CLO-SUP-');
      await admin.from('suppliers').insert({
        supplier_id: supId,
        org_id: 'ORG-001',
        user_id: userId,
        supplier_name: fullName,
        contact_info: contactNo ? `${email} · ${contactNo}` : email,
        status: 'Active',
      });
    } else if (roleId === 'ROL-006') {
      const cusId = await nextSupabasePrefixedId(admin, 'customers', 'customer_id', 'CLO-CUS-');
      await admin.from('customers').insert({
        customer_id: cusId,
        org_id: 'ORG-001',
        user_id: userId,
        full_name: fullName,
        contact_no: contactNo || null,
        email,
        status: 'Active',
      });
    }

    return NextResponse.json({ user: newUser }, { status: 201 });
  }

  // Fallback to local demo store
  const db = getDemoDb();
  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });
  }
  const userId = nextPrefixedId('USR-', db.users.map((u) => u.user_id), 1000);
  const newUser = {
    user_id: userId,
    org_id: 'ORG-001' as const,
    branch_id: roleId === 'ROL-003' || roleId === 'ROL-004' ? branchId : null,
    role_id: roleId,
    full_name: fullName,
    email,
    contact_no: contactNo || null,
    must_change_password: false,
    status: 'Active' as const,
    created_at: now,
    password_hash: hashPassword(password),
  };
  db.users.push(newUser);

  if (roleId === 'ROL-005') {
    db.suppliers.push({
      supplier_id: nextPrefixedId('CLO-SUP-', db.suppliers.map((s) => s.supplier_id), 1),
      org_id: 'ORG-001',
      user_id: userId,
      supplier_name: fullName,
      contact_info: contactNo ? `${email} · ${contactNo}` : email,
      status: 'Active',
    });
  } else if (roleId === 'ROL-006') {
    db.customers.push({
      customer_id: nextPrefixedId('CLO-CUS-', db.customers.map((c) => c.customer_id), 1),
      org_id: 'ORG-001',
      user_id: userId,
      full_name: fullName,
      contact_no: contactNo || null,
      email,
      status: 'Active',
    });
  }

  saveDemoDb(db);
  const { password_hash: _pw, ...safe } = newUser;
  void _pw;
  return NextResponse.json({ user: safe }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const actor = await requireRole(['ROL-002']);
  if (!actor) {
    return NextResponse.json({ error: 'Only Org Manager (ROL-002) can manage user access.' }, { status: 403 });
  }

  const body = await req.json();
  const targetUserId = String(body.user_id || '');

  // Hard rule: Org Manager (ROL-002) CANNOT edit another user's full_name in UI or backend
  if (typeof body.full_name === 'string' && targetUserId !== actor.user_id) {
    return NextResponse.json(
      { error: 'Org Manager (ROL-002) cannot edit another user\'s full_name.' },
      { status: 403 }
    );
  }

  if (body.role_id && !ALLOWED_ROLES.includes(body.role_id)) {
    return NextResponse.json({ error: 'Invalid role_id. ROL-001 is prohibited.' }, { status: 400 });
  }

  const patch: Record<string, unknown> = {};
  if (body.role_id && ALLOWED_ROLES.includes(body.role_id)) patch.role_id = body.role_id;
  if (body.branch_id !== undefined) patch.branch_id = body.branch_id ? String(body.branch_id) : null;
  if (body.status === 'Active' || body.status === 'Inactive') patch.status = body.status;

  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const { data: updated, error } = await admin
      .from('users')
      .update(patch)
      .eq('user_id', targetUserId)
      .eq('org_id', 'ORG-001')
      .select('user_id, org_id, branch_id, role_id, full_name, email, contact_no, avatar_url, must_change_password, status, created_at')
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!updated) return NextResponse.json({ error: 'User not found.' }, { status: 404 });
    return NextResponse.json({ user: updated });
  }

  const db = getDemoDb();
  const target = db.users.find((u) => u.user_id === targetUserId);
  if (!target) return NextResponse.json({ error: 'User not found.' }, { status: 404 });

  Object.assign(target, patch);
  saveDemoDb(db);
  const { password_hash: _pw, ...safe } = target;
  void _pw;
  return NextResponse.json({ user: safe });
}
