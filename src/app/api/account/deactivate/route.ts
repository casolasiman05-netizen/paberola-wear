import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookie, getCurrentUser } from '@/lib/auth';
import { getDemoDb, hashPassword, saveDemoDb } from '@/lib/demo-store';
import { createAdminSupabase, createServerSupabase, isServerSupabaseConfigured } from '@/lib/supabase/server';

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role_id !== 'ROL-006') {
    return NextResponse.json(
      { error: 'Only customer accounts can be self-deactivated.' },
      { status: 403 }
    );
  }

  const body = await req.json();
  const password = typeof body.password === 'string' ? body.password : '';
  if (!password) {
    return NextResponse.json(
      { error: 'Please enter your current password to confirm.' },
      { status: 400 }
    );
  }

  if (isServerSupabaseConfigured() && createAdminSupabase()) {
    const admin = createAdminSupabase()!;
    const sb = await createServerSupabase();
    const { error: authErr } = await sb.auth.signInWithPassword({
      email: user.email,
      password,
    });
    if (authErr) {
      return NextResponse.json({ error: 'Incorrect password.' }, { status: 401 });
    }

    const { data: cust } = await admin
      .from('customers')
      .select('customer_id')
      .eq('user_id', user.user_id)
      .maybeSingle();

    if (cust?.customer_id) {
      const { data: activeOrds } = await admin
        .from('orders')
        .select('order_id, status, fulfillment_status')
        .eq('customer_id', cust.customer_id)
        .neq('status', 'Cancelled');

      const hasInProgress = (activeOrds || []).some(
        (o) =>
          o.status === 'Pending' ||
          (o.status === 'Completed' && o.fulfillment_status !== 'Delivered')
      );
      if (hasInProgress) {
        return NextResponse.json(
          {
            error:
              'You still have pending or in-transit orders. Please cancel pending orders or wait for delivery before deactivating.',
          },
          { status: 400 }
        );
      }

      // Soft-deactivate only, never hard DELETE
      await admin
        .from('customers')
        .update({ status: 'Inactive' })
        .eq('customer_id', cust.customer_id);
    }

    await admin
      .from('users')
      .update({ status: 'Inactive' })
      .eq('user_id', user.user_id);

    await admin
      .from('cart_items')
      .update({ status: 'Inactive' })
      .eq('user_id', user.user_id)
      .eq('status', 'Active');

    await sb.auth.signOut();
    await clearSessionCookie();
    return NextResponse.json({ ok: true });
  }

  const db = getDemoDb();
  const target = db.users.find((u) => u.user_id === user.user_id);
  if (!target) {
    return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
  }

  if (target.password_hash !== hashPassword(password)) {
    return NextResponse.json({ error: 'Incorrect password.' }, { status: 401 });
  }

  const cust = db.customers.find((c) => c.user_id === user.user_id);
  if (cust) {
    const hasInProgress = db.orders.some(
      (o) =>
        o.customer_id === cust.customer_id &&
        (o.status === 'Pending' ||
          (o.status === 'Completed' && o.fulfillment_status !== 'Delivered'))
    );
    if (hasInProgress) {
      return NextResponse.json(
        {
          error:
            'You still have pending or in-transit orders. Please cancel pending orders or wait for delivery before deactivating.',
        },
        { status: 400 }
      );
    }
    cust.status = 'Inactive';
  }

  // Soft-deactivate only, never hard DELETE
  target.status = 'Inactive';
  for (const ci of db.cartItems) {
    if (ci.user_id === user.user_id && ci.status === 'Active') {
      ci.status = 'Inactive';
    }
  }

  saveDemoDb(db);
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
