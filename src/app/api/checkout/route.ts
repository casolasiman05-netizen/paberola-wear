import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { ensureCustomerForUser, getLiveSupabaseAdmin, nextSupabasePrefixedId } from '@/lib/data';
import { getDemoDb, nextPrefixedId, saveDemoDb } from '@/lib/demo-store';
import type { EWalletProvider, PaymentMethod } from '@/lib/types';

const ALLOWED_PROVIDERS: EWalletProvider[] = ['GCash', 'Maya', 'QR Ph'];

export async function POST(req: NextRequest) {
  const user = await requireRole(['ROL-006']);
  if (!user) {
    return NextResponse.json({ error: 'Only signed-in Customers (ROL-006) can place online orders.' }, { status: 403 });
  }

  const body = await req.json();
  const paymentMethod = (body.payment_method === 'Cash' ? 'Cash' : 'E-wallet') as PaymentMethod;
  const fulfillmentType = body.fulfillment_type === 'Pickup' ? 'Pickup' : 'Delivery';
  const provider = String(body.ewallet_provider || 'GCash') as EWalletProvider;
  const paymentRefInput = String(body.payment_reference || '').trim();
  const address = body.shipping_address;

  if (paymentMethod === 'E-wallet' && !ALLOWED_PROVIDERS.includes(provider)) {
    return NextResponse.json({ error: 'Only GCash, Maya, or QR Ph are supported.' }, { status: 400 });
  }
  if (fulfillmentType === 'Delivery' && (!address || !address.street_address || !address.city)) {
    return NextResponse.json({ error: 'Valid delivery address is required.' }, { status: 400 });
  }

  const branchId =
    fulfillmentType === 'Pickup' && (body.pickup_branch_id === 'BRN-001' || body.pickup_branch_id === 'BRN-002')
      ? String(body.pickup_branch_id)
      : 'BRN-001';

  const normalizedAddress =
    fulfillmentType === 'Pickup'
      ? {
          full_name: String(address?.full_name || user.full_name),
          contact_no: String(address?.contact_no || user.contact_no || '—'),
          street_address: branchId === 'BRN-002' ? 'Store Pickup · Bacolod Branch' : 'Store Pickup · Talisay (Main) Branch',
          barangay: branchId === 'BRN-002' ? 'Bacolod City' : 'Talisay City',
          city: branchId === 'BRN-002' ? 'Bacolod City' : 'Talisay City',
          province: 'Negros Occidental',
          postal_code: branchId === 'BRN-002' ? '6100' : '6115',
        }
      : address;

  const now = new Date().toISOString();
  const customer = await ensureCustomerForUser(user);
  const admin = getLiveSupabaseAdmin();

  if (admin) {
    const { data: cartItems } = await admin
      .from('cart_items')
      .select('*')
      .eq('user_id', user.user_id)
      .eq('status', 'Active');
    if (!cartItems || cartItems.length === 0) {
      return NextResponse.json({ error: 'Your bag is empty.' }, { status: 400 });
    }

    const productIds = Array.from(new Set(cartItems.map((c) => c.product_id)));
    const [{ data: products }, { data: invRows }] = await Promise.all([
      admin.from('products').select('*').in('product_id', productIds).eq('status', 'Active'),
      admin.from('inventory').select('*').eq('branch_id', branchId).in('product_id', productIds),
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

    for (const ci of cartItems) {
      const product = (products || []).find((p) => p.product_id === ci.product_id);
      if (!product) {
        return NextResponse.json({ error: 'One or more items in your bag are no longer available.' }, { status: 400 });
      }
      const inv = (invRows || []).find((i) => i.product_id === product.product_id);
      if (inv) {
        const available = Number(inv.quantity) - Number(inv.reserved_qty);
        if (available < Number(ci.quantity)) {
          return NextResponse.json(
            { error: `Insufficient stock for ${product.name} (${Math.max(0, available)} available).` },
            { status: 400 }
          );
        }
      }
      const unitPrice = Number(product.price);
      const qty = Number(ci.quantity);
      const lineTotal = unitPrice * qty;
      subtotal += lineTotal;
      orderItemsPayload.push({
        product_id: product.product_id,
        product_name: product.name,
        size: ci.size,
        quantity: qty,
        unit_price: unitPrice,
        line_total: lineTotal,
      });
    }

    const shippingFee = fulfillmentType === 'Pickup' || subtotal >= 1500 ? 0 : 120;
    const totalAmount = subtotal + shippingFee;
    const orderId = await nextSupabasePrefixedId(admin, 'orders', 'order_id', 'CLO-O-');
    const paymentRef =
      paymentMethod === 'E-wallet'
        ? paymentRefInput
          ? `${provider.toUpperCase()}-${paymentRefInput}`
          : `${provider.toUpperCase()}-${orderId}`
        : fulfillmentType === 'Pickup'
        ? `PICKUP-${orderId}`
        : `COD-${orderId}`;

    const { error: ordErr } = await admin.from('orders').insert({
      order_id: orderId,
      org_id: 'ORG-001',
      branch_id: branchId,
      customer_id: customer.customer_id,
      cashier_user_id: null,
      channel: 'Online',
      payment_method: paymentMethod,
      ewallet_provider: paymentMethod === 'E-wallet' ? provider : null,
      subtotal,
      shipping_fee: shippingFee,
      total_amount: totalAmount,
      amount_received: null,
      change_amount: null,
      shipping_address: normalizedAddress,
      fulfillment_status: 'Placed',
      status: 'Pending',
      paymongo_checkout_id: paymentRef,
      created_at: now,
    });
    if (ordErr) {
      return NextResponse.json({ error: ordErr.message }, { status: 500 });
    }

    for (const item of orderItemsPayload) {
      const oiId = await nextSupabasePrefixedId(admin, 'order_items', 'order_item_id', 'OI-');
      await admin.from('order_items').insert({
        order_item_id: oiId,
        order_id: orderId,
        ...item,
      });

      const inv = (invRows || []).find((i) => i.product_id === item.product_id);
      if (inv) {
        const nextReserved = Number(inv.reserved_qty) + item.quantity;
        inv.reserved_qty = nextReserved;
        await admin
          .from('inventory')
          .update({ reserved_qty: nextReserved, updated_at: now })
          .eq('inventory_id', inv.inventory_id);
      }

      const movId = await nextSupabasePrefixedId(admin, 'stock_movements', 'movement_id', 'MOV-');
      await admin.from('stock_movements').insert({
        movement_id: movId,
        org_id: 'ORG-001',
        branch_id: branchId,
        product_id: item.product_id,
        movement_type: 'RESERVE',
        quantity_delta: -item.quantity,
        reference_id: orderId,
        notes:
          paymentMethod === 'Cash'
            ? fulfillmentType === 'Pickup'
              ? 'Online Cash on Pickup order placed'
              : 'Online COD order placed'
            : `Online ${provider} ref ${paymentRefInput} submitted`,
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
      event_type:
        paymentMethod === 'Cash'
          ? fulfillmentType === 'Pickup'
            ? 'online.pickup.placed'
            : 'online.cod.placed'
          : 'online.ewallet.reference_submitted',
      status: 'Pending',
      created_at: now,
    });

    await admin
      .from('cart_items')
      .update({ status: 'Inactive' })
      .eq('user_id', user.user_id)
      .eq('status', 'Active');

    return NextResponse.json({
      order_id: orderId,
      payment_method: paymentMethod,
      checkout_url: `/orders/confirmation?orderId=${encodeURIComponent(orderId)}`,
      total_amount: totalAmount,
    });
  }

  // Fallback to local demo store
  const db = getDemoDb();
  const cartItems = db.cartItems.filter((c) => c.user_id === user.user_id && c.status === 'Active');
  if (cartItems.length === 0) {
    return NextResponse.json({ error: 'Your bag is empty.' }, { status: 400 });
  }

  let subtotal = 0;
  const orderItemsPayload: {
    product_id: string;
    product_name: string;
    size: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }[] = [];

  for (const ci of cartItems) {
    const product = db.products.find((p) => p.product_id === ci.product_id && p.status === 'Active');
    if (!product) {
      return NextResponse.json({ error: 'One or more items in your bag are no longer available.' }, { status: 400 });
    }
    const inv = db.inventory.find((i) => i.branch_id === branchId && i.product_id === product.product_id);
    if (inv) {
      const available = inv.quantity - inv.reserved_qty;
      if (available < ci.quantity) {
        return NextResponse.json(
          { error: `Insufficient stock for ${product.name} (${Math.max(0, available)} available).` },
          { status: 400 }
        );
      }
    }
    const lineTotal = product.price * ci.quantity;
    subtotal += lineTotal;
    orderItemsPayload.push({
      product_id: product.product_id,
      product_name: product.name,
      size: ci.size,
      quantity: ci.quantity,
      unit_price: product.price,
      line_total: lineTotal,
    });
  }

  const shippingFee = fulfillmentType === 'Pickup' || subtotal >= 1500 ? 0 : 120;
  const totalAmount = subtotal + shippingFee;
  const orderId = nextPrefixedId('CLO-O-', db.orders.map((o) => o.order_id), 1);
  const paymentRef =
    paymentMethod === 'E-wallet'
      ? paymentRefInput
        ? `${provider.toUpperCase()}-${paymentRefInput}`
        : `${provider.toUpperCase()}-${orderId}`
      : fulfillmentType === 'Pickup'
      ? `PICKUP-${orderId}`
      : `COD-${orderId}`;

  for (const item of orderItemsPayload) {
    const inv = db.inventory.find((i) => i.branch_id === branchId && i.product_id === item.product_id);
    if (inv) {
      inv.reserved_qty += item.quantity;
      inv.updated_at = now;
    }
    db.stockMovements.push({
      movement_id: nextPrefixedId('MOV-', db.stockMovements.map((m) => m.movement_id), 1),
      org_id: 'ORG-001',
      branch_id: branchId,
      product_id: item.product_id,
      movement_type: 'RESERVE',
      quantity_delta: -item.quantity,
      reference_id: orderId,
      notes:
        paymentMethod === 'Cash'
          ? fulfillmentType === 'Pickup'
            ? 'Online Cash on Pickup order placed'
            : 'Online COD order placed'
          : `Online ${provider} ref ${paymentRefInput} submitted`,
      created_by: user.user_id,
      created_at: now,
    });
  }

  db.orders.push({
    order_id: orderId,
    org_id: 'ORG-001',
    branch_id: branchId,
    customer_id: customer.customer_id,
    cashier_user_id: null,
    channel: 'Online',
    payment_method: paymentMethod,
    ewallet_provider: paymentMethod === 'E-wallet' ? provider : null,
    subtotal,
    shipping_fee: shippingFee,
    total_amount: totalAmount,
    amount_received: null,
    change_amount: null,
    shipping_address: normalizedAddress,
    fulfillment_status: 'Placed',
    status: 'Pending',
    paymongo_checkout_id: paymentRef,
    created_at: now,
  });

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
    event_type:
      paymentMethod === 'Cash'
        ? fulfillmentType === 'Pickup'
          ? 'online.pickup.placed'
          : 'online.cod.placed'
        : 'online.ewallet.reference_submitted',
    status: 'Pending',
    created_at: now,
  });

  for (const ci of cartItems) {
    ci.status = 'Inactive';
  }

  saveDemoDb(db);
  return NextResponse.json({
    order_id: orderId,
    payment_method: paymentMethod,
    checkout_url: `/orders/confirmation?orderId=${encodeURIComponent(orderId)}`,
    total_amount: totalAmount,
  });
}
