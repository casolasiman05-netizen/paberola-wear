import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getLiveSupabaseAdmin, nextSupabasePrefixedId } from '@/lib/data';
import { getDemoDb, nextPrefixedId, saveDemoDb } from '@/lib/demo-store';
import type { EWalletProvider, PaymentMethod } from '@/lib/types';

export async function POST(req: NextRequest) {
  // Strictly Cashier (ROL-004) ONLY — Staff (ROL-003) has NO POS access
  const user = await requireRole(['ROL-004']);
  if (!user) {
    return NextResponse.json({ error: 'Only Cashier (ROL-004) has POS Terminal access.' }, { status: 403 });
  }
  if (!user.branch_id) {
    return NextResponse.json({ error: 'Cashier must be assigned to a branch.' }, { status: 400 });
  }

  const body = await req.json();
  const paymentMethod = String(body.payment_method || 'Cash') as PaymentMethod;
  const ewalletProvider = (body.ewallet_provider || 'GCash') as EWalletProvider;
  const paymentRefInput = String(body.payment_reference || '').trim();
  const items = Array.isArray(body.items) ? body.items : [];
  const amountReceived = body.amount_received !== undefined ? Number(body.amount_received) : null;

  if (!['Cash', 'E-wallet'].includes(paymentMethod)) {
    return NextResponse.json({ error: 'Invalid payment method. Use Cash or E-wallet.' }, { status: 400 });
  }
  if (paymentMethod === 'E-wallet' && !['GCash', 'Maya', 'QR Ph'].includes(ewalletProvider)) {
    return NextResponse.json({ error: 'Only GCash, Maya, or QR Ph are supported for E-wallet.' }, { status: 400 });
  }
  if (items.length === 0) {
    return NextResponse.json({ error: 'POS cart is empty.' }, { status: 400 });
  }

  const now = new Date().toISOString();
  const isCash = paymentMethod === 'Cash';

  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const productIds = Array.from(new Set(items.map((r: { product_id: string }) => r.product_id)));
    const [{ data: products }, { data: invRows }] = await Promise.all([
      admin.from('products').select('*').in('product_id', productIds).eq('status', 'Active'),
      admin.from('inventory').select('*').eq('branch_id', user.branch_id).in('product_id', productIds),
    ]);

    let subtotal = 0;
    const orderItemsPayload: {
      product_id: string;
      product_name: string;
      size: string;
      quantity: number;
      unit_price: number;
      line_total: number;
    }[] = [];

    for (const raw of items) {
      const product = (products || []).find((p) => p.product_id === raw.product_id);
      if (!product) return NextResponse.json({ error: `Invalid product ${raw.product_id}` }, { status: 400 });
      const qty = Math.max(1, Number(raw.quantity || 1));
      const inv = (invRows || []).find((i) => i.product_id === product.product_id);
      if (inv) {
        const available = Number(inv.quantity) - Number(inv.reserved_qty);
        if (available < qty) {
          return NextResponse.json(
            { error: `Insufficient stock for ${product.name} (${Math.max(0, available)} available).` },
            { status: 400 }
          );
        }
      }
      const unitPrice = Number(product.price);
      const lineTotal = unitPrice * qty;
      subtotal += lineTotal;
      orderItemsPayload.push({
        product_id: product.product_id,
        product_name: product.name,
        size: String(raw.size || 'M'),
        quantity: qty,
        unit_price: unitPrice,
        line_total: lineTotal,
      });
    }

    if (isCash && (amountReceived === null || amountReceived < subtotal)) {
      return NextResponse.json({ error: 'Amount received must cover the total.' }, { status: 400 });
    }

    const orderId = await nextSupabasePrefixedId(admin, 'orders', 'order_id', 'CLO-O-');
    const paymentRef = isCash
      ? `CASH-${user.branch_id}-${orderId}`
      : paymentRefInput
      ? `${ewalletProvider.toUpperCase()}-${paymentRefInput}`
      : `${ewalletProvider.toUpperCase()}-${user.branch_id}-${orderId}`;

    const order = {
      order_id: orderId,
      org_id: 'ORG-001' as const,
      branch_id: user.branch_id,
      customer_id: 'CLO-CUS-0000',
      cashier_user_id: user.user_id,
      channel: 'POS' as const,
      payment_method: paymentMethod,
      ewallet_provider: isCash ? null : ewalletProvider,
      subtotal,
      shipping_fee: 0,
      total_amount: subtotal,
      amount_received: isCash ? amountReceived : subtotal,
      change_amount: isCash && amountReceived !== null ? amountReceived - subtotal : 0,
      shipping_address: null,
      fulfillment_status: 'Delivered' as const,
      status: 'Completed' as const,
      paymongo_checkout_id: isCash ? null : paymentRef,
      created_at: now,
    };

    const { error: ordErr } = await admin.from('orders').insert(order);
    if (ordErr) return NextResponse.json({ error: ordErr.message }, { status: 500 });

    for (const item of orderItemsPayload) {
      const oiId = await nextSupabasePrefixedId(admin, 'order_items', 'order_item_id', 'OI-');
      await admin.from('order_items').insert({ order_item_id: oiId, order_id: orderId, ...item });

      const inv = (invRows || []).find((i) => i.product_id === item.product_id);
      if (inv) {
        const nextQty = Math.max(0, Number(inv.quantity) - item.quantity);
        inv.quantity = nextQty;
        await admin
          .from('inventory')
          .update({ quantity: nextQty, updated_at: now })
          .eq('inventory_id', inv.inventory_id);
      }

      const movId = await nextSupabasePrefixedId(admin, 'stock_movements', 'movement_id', 'MOV-');
      await admin.from('stock_movements').insert({
        movement_id: movId,
        org_id: 'ORG-001',
        branch_id: user.branch_id,
        product_id: item.product_id,
        movement_type: 'OUT',
        quantity_delta: -item.quantity,
        reference_id: orderId,
        notes: isCash ? 'POS Cash sale' : `POS ${ewalletProvider} sale (${paymentRef})`,
        created_by: user.user_id,
        created_at: now,
      });
    }

    const payId = await nextSupabasePrefixedId(admin, 'payment_logs', 'log_id', 'PAY-');
    await admin.from('payment_logs').insert({
      log_id: payId,
      org_id: 'ORG-001',
      order_id: orderId,
      payment_reference: paymentRef,
      event_type: isCash ? 'pos.cash.completed' : 'pos.ewallet.completed',
      status: 'Completed',
      created_at: now,
    });

    return NextResponse.json({ order });
  }

  // Fallback to local demo store
  const db = getDemoDb();
  let subtotal = 0;
  const orderItemsPayload: {
    product_id: string;
    product_name: string;
    size: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }[] = [];

  for (const raw of items) {
    const product = db.products.find((p) => p.product_id === raw.product_id && p.status === 'Active');
    if (!product) return NextResponse.json({ error: `Invalid product ${raw.product_id}` }, { status: 400 });
    const qty = Math.max(1, Number(raw.quantity || 1));
    const inv = db.inventory.find((i) => i.branch_id === user.branch_id && i.product_id === product.product_id);
    if (inv) {
      const available = inv.quantity - inv.reserved_qty;
      if (available < qty) {
        return NextResponse.json(
          { error: `Insufficient stock for ${product.name} (${Math.max(0, available)} available).` },
          { status: 400 }
        );
      }
    }
    const lineTotal = product.price * qty;
    subtotal += lineTotal;
    orderItemsPayload.push({
      product_id: product.product_id,
      product_name: product.name,
      size: String(raw.size || 'M'),
      quantity: qty,
      unit_price: product.price,
      line_total: lineTotal,
    });
  }

  if (isCash && (amountReceived === null || amountReceived < subtotal)) {
    return NextResponse.json({ error: 'Amount received must cover the total.' }, { status: 400 });
  }

  const orderId = nextPrefixedId('CLO-O-', db.orders.map((o) => o.order_id), 1);
  const paymentRef = isCash
    ? `CASH-${user.branch_id}-${orderId}`
    : paymentRefInput
    ? `${ewalletProvider.toUpperCase()}-${paymentRefInput}`
    : `${ewalletProvider.toUpperCase()}-${user.branch_id}-${orderId}`;

  for (const item of orderItemsPayload) {
    const inv = db.inventory.find((i) => i.branch_id === user.branch_id && i.product_id === item.product_id);
    if (inv) {
      inv.quantity = Math.max(0, inv.quantity - item.quantity);
      inv.updated_at = now;
    }
    db.stockMovements.push({
      movement_id: nextPrefixedId('MOV-', db.stockMovements.map((m) => m.movement_id), 1),
      org_id: 'ORG-001',
      branch_id: user.branch_id,
      product_id: item.product_id,
      movement_type: 'OUT',
      quantity_delta: -item.quantity,
      reference_id: orderId,
      notes: isCash ? 'POS Cash sale' : `POS ${ewalletProvider} sale (${paymentRef})`,
      created_by: user.user_id,
      created_at: now,
    });
  }

  const order = {
    order_id: orderId,
    org_id: 'ORG-001' as const,
    branch_id: user.branch_id,
    customer_id: 'CLO-CUS-0000',
    cashier_user_id: user.user_id,
    channel: 'POS' as const,
    payment_method: paymentMethod,
    ewallet_provider: isCash ? null : ewalletProvider,
    subtotal,
    shipping_fee: 0,
    total_amount: subtotal,
    amount_received: isCash ? amountReceived : subtotal,
    change_amount: isCash && amountReceived !== null ? amountReceived - subtotal : 0,
    shipping_address: null,
    fulfillment_status: 'Delivered' as const,
    status: 'Completed' as const,
    paymongo_checkout_id: isCash ? null : paymentRef,
    created_at: now,
  };

  db.orders.push(order);
  for (const item of orderItemsPayload) {
    db.orderItems.push({
      order_item_id: nextPrefixedId('OI-', db.orderItems.map((o) => o.order_item_id), 1),
      order_id: orderId,
      ...item,
    });
  }

  db.paymentLogs.push({
    log_id: nextPrefixedId('PAY-', db.paymentLogs.map((l) => l.log_id), 1),
    org_id: 'ORG-001',
    order_id: orderId,
    payment_reference: paymentRef,
    event_type: isCash ? 'pos.cash.completed' : 'pos.ewallet.completed',
    status: 'Completed',
    created_at: now,
  });

  saveDemoDb(db);
  return NextResponse.json({ order });
}
