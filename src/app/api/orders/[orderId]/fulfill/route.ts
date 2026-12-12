import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getLiveSupabaseAdmin, nextSupabasePrefixedId } from '@/lib/data';
import { getDemoDb, nextPrefixedId, saveDemoDb } from '@/lib/demo-store';
import type { FulfillmentStatus } from '@/lib/types';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  const user = await requireRole(['ROL-002', 'ROL-003']);
  if (!user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { orderId } = await params;
  const body = await req.json();
  const nextStatus = String(body.fulfillment_status || 'Confirmed') as FulfillmentStatus;
  if (!['Confirmed', 'Packed', 'Delivered'].includes(nextStatus)) {
    return NextResponse.json({ error: 'Invalid fulfillment status.' }, { status: 400 });
  }

  const now = new Date().toISOString();
  const admin = getLiveSupabaseAdmin();

  if (admin) {
    const { data: order } = await admin.from('orders').select('*').eq('order_id', orderId).maybeSingle();
    if (!order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    if (order.status === 'Cancelled') {
      return NextResponse.json({ error: 'Cancelled orders cannot be fulfilled.' }, { status: 400 });
    }
    if (user.role_id === 'ROL-003' && order.branch_id !== user.branch_id) {
      return NextResponse.json({ error: 'Staff can only fulfill orders in their assigned branch.' }, { status: 403 });
    }

    const completePending = nextStatus === 'Delivered' && order.status === 'Pending';
    const nextOrderStatus = completePending ? 'Completed' : order.status;

    const { data: updated, error: updErr } = await admin
      .from('orders')
      .update({ fulfillment_status: nextStatus, status: nextOrderStatus })
      .eq('order_id', orderId)
      .select('*')
      .single();
    if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });

    if (completePending) {
      const { data: items } = await admin.from('order_items').select('*').eq('order_id', orderId);
      for (const item of items || []) {
        const { data: inv } = await admin
          .from('inventory')
          .select('*')
          .eq('branch_id', order.branch_id)
          .eq('product_id', item.product_id)
          .maybeSingle();
        if (inv) {
          await admin
            .from('inventory')
            .update({
              reserved_qty: Math.max(0, Number(inv.reserved_qty) - Number(item.quantity)),
              quantity: Math.max(0, Number(inv.quantity) - Number(item.quantity)),
              updated_at: now,
            })
            .eq('inventory_id', inv.inventory_id);
        }
        const movId = await nextSupabasePrefixedId(admin, 'stock_movements', 'movement_id', 'MOV-');
        await admin.from('stock_movements').insert({
          movement_id: movId,
          org_id: 'ORG-001',
          branch_id: order.branch_id,
          product_id: item.product_id,
          movement_type: 'OUT',
          quantity_delta: -Number(item.quantity),
          reference_id: order.order_id,
          notes:
            order.payment_method === 'Cash'
              ? 'Online COD/Pickup order delivered & collected'
              : `Online ${order.ewallet_provider || 'E-wallet'} order verified & delivered`,
          created_by: user.user_id,
          created_at: now,
        });
      }
      const payId = await nextSupabasePrefixedId(admin, 'payment_logs', 'log_id', 'PAY-');
      await admin.from('payment_logs').insert({
        log_id: payId,
        org_id: 'ORG-001',
        order_id: order.order_id,
        payment_reference: order.paymongo_checkout_id || `PAY-${order.order_id}`,
        event_type:
          order.payment_method === 'Cash'
            ? 'online.cash.collected'
            : 'online.ewallet.verified',
        status: 'Completed',
        created_at: now,
      });
    }

    return NextResponse.json({ order: updated });
  }

  // Fallback to local demo store
  const db = getDemoDb();
  const order = db.orders.find((o) => o.order_id === orderId);
  if (!order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });

  if (order.status === 'Cancelled') {
    return NextResponse.json({ error: 'Cancelled orders cannot be fulfilled.' }, { status: 400 });
  }
  if (user.role_id === 'ROL-003' && order.branch_id !== user.branch_id) {
    return NextResponse.json({ error: 'Staff can only fulfill orders in their assigned branch.' }, { status: 403 });
  }

  order.fulfillment_status = nextStatus;

  if (nextStatus === 'Delivered' && order.status === 'Pending') {
    order.status = 'Completed';
    const items = db.orderItems.filter((it) => it.order_id === order.order_id);
    for (const item of items) {
      const inv = db.inventory.find(
        (i) => i.branch_id === order.branch_id && i.product_id === item.product_id
      );
      if (inv) {
        inv.reserved_qty = Math.max(0, inv.reserved_qty - item.quantity);
        inv.quantity = Math.max(0, inv.quantity - item.quantity);
        inv.updated_at = now;
      }
      db.stockMovements.push({
        movement_id: nextPrefixedId('MOV-', db.stockMovements.map((m) => m.movement_id), 1),
        org_id: 'ORG-001',
        branch_id: order.branch_id,
        product_id: item.product_id,
        movement_type: 'OUT',
        quantity_delta: -item.quantity,
        reference_id: order.order_id,
        notes:
          order.payment_method === 'Cash'
            ? 'Online COD/Pickup order delivered & collected'
            : `Online ${order.ewallet_provider || 'E-wallet'} order verified & delivered`,
        created_by: user.user_id,
        created_at: now,
      });
    }
    db.paymentLogs.push({
      log_id: nextPrefixedId('PAY-', db.paymentLogs.map((l) => l.log_id), 1),
      org_id: 'ORG-001',
      order_id: order.order_id,
      payment_reference: order.paymongo_checkout_id || `PAY-${order.order_id}`,
      event_type:
        order.payment_method === 'Cash'
          ? 'online.cash.collected'
          : 'online.ewallet.verified',
      status: 'Completed',
      created_at: now,
    });
  }

  saveDemoDb(db);
  return NextResponse.json({ order });
}
