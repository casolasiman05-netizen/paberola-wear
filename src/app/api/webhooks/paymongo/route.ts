import { NextRequest, NextResponse } from 'next/server';
import { getLiveSupabaseAdmin, nextSupabasePrefixedId } from '@/lib/data';
import { getDemoDb, nextPrefixedId, saveDemoDb } from '@/lib/demo-store';
import { verifyPayMongoWebhookSignature } from '@/lib/paymongo';

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const sig = req.headers.get('paymongo-signature');

  if (!verifyPayMongoWebhookSignature(rawBody, sig)) {
    return NextResponse.json({ error: 'Invalid PayMongo signature' }, { status: 401 });
  }

  try {
    const payload = JSON.parse(rawBody);
    const eventType: string = payload?.data?.attributes?.type || payload?.event_type || '';
    const resource = payload?.data?.attributes?.data || {};
    const referenceNumber: string =
      resource?.attributes?.reference_number || payload?.order_id || '';
    const checkoutId: string = resource?.id || payload?.payment_reference || '';

    const now = new Date().toISOString();
    const isPaid = eventType === 'checkout_session.payment.paid' || eventType === 'payment.paid';
    const isExpired =
      eventType === 'checkout_session.payment.expired' ||
      eventType === 'payment.failed' ||
      eventType === 'expired';

    const admin = getLiveSupabaseAdmin();
    if (admin) {
      let order = null;
      if (referenceNumber) {
        const { data } = await admin.from('orders').select('*').eq('order_id', referenceNumber).maybeSingle();
        order = data;
      }
      if (!order && checkoutId) {
        const { data } = await admin.from('orders').select('*').eq('paymongo_checkout_id', checkoutId).maybeSingle();
        order = data;
      }
      if (!order) {
        return NextResponse.json({ error: 'Order not found for webhook' }, { status: 404 });
      }

      const paymentRef = checkoutId || order.paymongo_checkout_id || order.order_id;
      const { data: dup } = await admin
        .from('payment_logs')
        .select('log_id')
        .eq('payment_reference', paymentRef)
        .eq('event_type', eventType)
        .maybeSingle();
      if (dup) {
        return NextResponse.json({ ok: true, duplicate: true, status: order.status });
      }

      if (isPaid) {
        if (order.status === 'Completed') {
          return NextResponse.json({ ok: true, idempotent: true, status: order.status });
        }
        if (order.status === 'Pending') {
          const nextFulfillment = order.channel === 'POS' ? 'Delivered' : order.fulfillment_status;
          await admin
            .from('orders')
            .update({ status: 'Completed', fulfillment_status: nextFulfillment })
            .eq('order_id', order.order_id);

          const { data: items } = await admin.from('order_items').select('*').eq('order_id', order.order_id);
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
              notes: 'PayMongo webhook paid',
              created_by: null,
              created_at: now,
            });
          }

          const payId = await nextSupabasePrefixedId(admin, 'payment_logs', 'log_id', 'PAY-');
          await admin.from('payment_logs').insert({
            log_id: payId,
            org_id: 'ORG-001',
            order_id: order.order_id,
            payment_reference: paymentRef,
            event_type: eventType,
            status: 'Completed',
            raw_payload: payload,
            created_at: now,
          });
        }
        return NextResponse.json({ ok: true, status: 'Completed' });
      }

      if (isExpired) {
        if (order.status === 'Cancelled') {
          return NextResponse.json({ ok: true, idempotent: true, status: order.status });
        }
        if (order.status === 'Pending') {
          await admin.from('orders').update({ status: 'Cancelled' }).eq('order_id', order.order_id);
          const { data: items } = await admin.from('order_items').select('*').eq('order_id', order.order_id);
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
              movement_type: 'RELEASE',
              quantity_delta: Number(item.quantity),
              reference_id: order.order_id,
              notes: 'PayMongo webhook expired — stock released',
              created_by: null,
              created_at: now,
            });
          }
          const payId = await nextSupabasePrefixedId(admin, 'payment_logs', 'log_id', 'PAY-');
          await admin.from('payment_logs').insert({
            log_id: payId,
            org_id: 'ORG-001',
            order_id: order.order_id,
            payment_reference: paymentRef,
            event_type: eventType,
            status: 'Cancelled',
            raw_payload: payload,
            created_at: now,
          });
        }
        return NextResponse.json({ ok: true, status: 'Cancelled' });
      }

      return NextResponse.json({ ok: true, ignored: eventType });
    }

    // Fallback to local demo store
    const db = getDemoDb();
    const order = db.orders.find(
      (o) =>
        (referenceNumber && o.order_id === referenceNumber) ||
        (checkoutId && o.paymongo_checkout_id === checkoutId)
    );

    if (!order) {
      return NextResponse.json({ error: 'Order not found for webhook' }, { status: 404 });
    }

    const paymentRef = checkoutId || order.paymongo_checkout_id || order.order_id;
    if (
      db.paymentLogs.some(
        (l) => l.payment_reference === paymentRef && l.event_type === eventType
      )
    ) {
      return NextResponse.json({ ok: true, duplicate: true, status: order.status });
    }

    if (isPaid) {
      if (order.status === 'Completed') {
        return NextResponse.json({ ok: true, idempotent: true, status: order.status });
      }
      if (order.status === 'Pending') {
        order.status = 'Completed';
        if (order.channel === 'POS') order.fulfillment_status = 'Delivered';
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
            notes: 'PayMongo webhook paid',
            created_by: null,
            created_at: now,
          });
        }
        db.paymentLogs.push({
          log_id: nextPrefixedId('PAY-', db.paymentLogs.map((l) => l.log_id), 1),
          org_id: 'ORG-001',
          order_id: order.order_id,
          payment_reference: paymentRef,
          event_type: eventType,
          status: 'Completed',
          created_at: now,
        });
        saveDemoDb(db);
      }
      return NextResponse.json({ ok: true, status: order.status });
    }

    if (isExpired) {
      if (order.status === 'Cancelled') {
        return NextResponse.json({ ok: true, idempotent: true, status: order.status });
      }
      if (order.status === 'Pending') {
        order.status = 'Cancelled';
        const items = db.orderItems.filter((it) => it.order_id === order.order_id);
        for (const item of items) {
          const inv = db.inventory.find(
            (i) => i.branch_id === order.branch_id && i.product_id === item.product_id
          );
          if (inv) {
            inv.reserved_qty = Math.max(0, inv.reserved_qty - item.quantity);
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
            notes: 'PayMongo webhook expired — stock released',
            created_by: null,
            created_at: now,
          });
        }
        db.paymentLogs.push({
          log_id: nextPrefixedId('PAY-', db.paymentLogs.map((l) => l.log_id), 1),
          org_id: 'ORG-001',
          order_id: order.order_id,
          payment_reference: paymentRef,
          event_type: eventType,
          status: 'Cancelled',
          created_at: now,
        });
        saveDemoDb(db);
      }
      return NextResponse.json({ ok: true, status: order.status });
    }

    return NextResponse.json({ ok: true, ignored: eventType });
  } catch {
    return NextResponse.json({ error: 'Invalid webhook payload' }, { status: 400 });
  }
}
