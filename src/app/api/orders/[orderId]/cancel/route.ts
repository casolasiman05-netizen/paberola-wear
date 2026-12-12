import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getLiveSupabaseAdmin, nextSupabasePrefixedId } from '@/lib/data';
import { getDemoDb, nextPrefixedId, saveDemoDb } from '@/lib/demo-store';

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { orderId } = await params;
  const now = new Date().toISOString();

  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const { data: order } = await admin.from('orders').select('*').eq('order_id', orderId).maybeSingle();
    if (!order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });

    if (user.role_id === 'ROL-002') {
      // Org Manager can cancel org-wide
    } else if (user.role_id === 'ROL-006') {
      const { data: customer } = await admin
        .from('customers')
        .select('customer_id')
        .eq('user_id', user.user_id)
        .maybeSingle();
      if (!customer || order.customer_id !== customer.customer_id) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      if (order.status !== 'Pending') {
        return NextResponse.json({ error: 'Customers can only cancel Pending orders.' }, { status: 400 });
      }
    } else {
      return NextResponse.json({ error: 'Your role cannot cancel orders.' }, { status: 403 });
    }

    if (order.status === 'Cancelled') {
      return NextResponse.json({ error: 'Order is already Cancelled.' }, { status: 400 });
    }

    const wasPending = order.status === 'Pending';
    const { data: updated, error: updErr } = await admin
      .from('orders')
      .update({ status: 'Cancelled' })
      .eq('order_id', orderId)
      .select('*')
      .single();
    if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });

    const { data: items } = await admin.from('order_items').select('*').eq('order_id', orderId);
    for (const item of items || []) {
      const { data: inv } = await admin
        .from('inventory')
        .select('*')
        .eq('branch_id', order.branch_id)
        .eq('product_id', item.product_id)
        .maybeSingle();
      if (inv) {
        const qty = Number(item.quantity);
        if (wasPending && Number(inv.reserved_qty) >= qty) {
          await admin
            .from('inventory')
            .update({ reserved_qty: Number(inv.reserved_qty) - qty, updated_at: now })
            .eq('inventory_id', inv.inventory_id);
        } else {
          await admin
            .from('inventory')
            .update({ quantity: Number(inv.quantity) + qty, updated_at: now })
            .eq('inventory_id', inv.inventory_id);
        }
      }
      const movId = await nextSupabasePrefixedId(admin, 'stock_movements', 'movement_id', 'MOV-');
      await admin.from('stock_movements').insert({
        movement_id: movId,
        org_id: 'ORG-001',
        branch_id: order.branch_id,
        product_id: item.product_id,
        movement_type: 'RELEASE',
        quantity_delta: Number(item.quantity),
        reference_id: order.order_id,
        notes: `Order ${order.order_id} cancelled by ${user.user_id}`,
        created_by: user.user_id,
        created_at: now,
      });
    }

    return NextResponse.json({ order: updated });
  }

  // Fallback to local demo store
  const db = getDemoDb();
  const order = db.orders.find((o) => o.order_id === orderId);
  if (!order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });

  if (user.role_id === 'ROL-002') {
    // Org Manager can cancel org-wide
  } else if (user.role_id === 'ROL-006') {
    const customer = db.customers.find((c) => c.user_id === user.user_id);
    if (!customer || order.customer_id !== customer.customer_id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    if (order.status !== 'Pending') {
      return NextResponse.json({ error: 'Customers can only cancel Pending orders.' }, { status: 400 });
    }
  } else {
    return NextResponse.json({ error: 'Your role cannot cancel orders.' }, { status: 403 });
  }

  if (order.status === 'Cancelled') {
    return NextResponse.json({ error: 'Order is already Cancelled.' }, { status: 400 });
  }

  const wasPending = order.status === 'Pending';
  order.status = 'Cancelled';

  const items = db.orderItems.filter((it) => it.order_id === order.order_id);
  for (const item of items) {
    const inv = db.inventory.find((i) => i.branch_id === order.branch_id && i.product_id === item.product_id);
    if (inv) {
      if (wasPending && inv.reserved_qty >= item.quantity) {
        inv.reserved_qty -= item.quantity;
      } else {
        inv.quantity += item.quantity;
      }
      inv.updated_at = now;
    }
    db.stockMovements.push({
      movement_id: nextPrefixedId('MOV-', db.stockMovements.map((m) => m.movement_id), 1),
      org_id: 'ORG-001',
      branch_id: order.branch_id,
      product_id: item.product_id,
      movement_type: 'RELEASE',
      quantity_delta: item.quantity,
      reference_id: order.order_id,
      notes: `Order ${order.order_id} cancelled by ${user.user_id}`,
      created_by: user.user_id,
      created_at: now,
    });
  }

  saveDemoDb(db);
  return NextResponse.json({ order });
}
