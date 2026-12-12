import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getLiveSupabaseAdmin, nextSupabasePrefixedId } from '@/lib/data';
import { getDemoDb, nextPrefixedId, saveDemoDb } from '@/lib/demo-store';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ items: [] });

  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const { data: cartRows } = await admin
      .from('cart_items')
      .select('*')
      .eq('user_id', user.user_id)
      .eq('status', 'Active')
      .order('created_at', { ascending: false });
    if (!cartRows || cartRows.length === 0) return NextResponse.json({ items: [] });

    const productIds = Array.from(new Set(cartRows.map((c) => c.product_id)));
    const { data: prods } = await admin
      .from('products')
      .select('*')
      .in('product_id', productIds)
      .eq('status', 'Active');

    const prodMap = new Map((prods || []).map((p) => [p.product_id, { ...p, price: Number(p.price || 0) }]));
    const items = cartRows
      .map((c) => ({ ...c, quantity: Number(c.quantity || 1), product: prodMap.get(c.product_id) }))
      .filter((c) => Boolean(c.product));
    return NextResponse.json({ items });
  }

  const db = getDemoDb();
  const items = db.cartItems
    .filter((c) => c.user_id === user.user_id && c.status === 'Active')
    .map((c) => {
      const product = db.products.find((p) => p.product_id === c.product_id);
      return { ...c, product };
    })
    .filter((c) => c.product && c.product.status === 'Active');

  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Please sign in to add items to your bag.' }, { status: 401 });
  }

  const body = await req.json();
  const productId = String(body.product_id || '');
  const size = String(body.size || 'M');
  const quantity = Math.max(1, Number(body.quantity || 1));

  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const { data: product } = await admin
      .from('products')
      .select('product_id')
      .eq('product_id', productId)
      .eq('status', 'Active')
      .maybeSingle();
    if (!product) {
      return NextResponse.json({ error: 'Product not found or inactive.' }, { status: 404 });
    }

    const { data: existing } = await admin
      .from('cart_items')
      .select('*')
      .eq('user_id', user.user_id)
      .eq('product_id', productId)
      .eq('size', size)
      .eq('status', 'Active')
      .maybeSingle();

    if (existing) {
      await admin
        .from('cart_items')
        .update({ quantity: Number(existing.quantity) + quantity })
        .eq('cart_item_id', existing.cart_item_id);
    } else {
      const cartItemId = await nextSupabasePrefixedId(admin, 'cart_items', 'cart_item_id', 'BAG-');
      await admin.from('cart_items').insert({
        cart_item_id: cartItemId,
        user_id: user.user_id,
        product_id: productId,
        size,
        quantity,
        status: 'Active',
      });
    }
    return NextResponse.json({ ok: true });
  }

  const db = getDemoDb();
  const product = db.products.find((p) => p.product_id === productId && p.status === 'Active');
  if (!product) {
    return NextResponse.json({ error: 'Product not found or inactive.' }, { status: 404 });
  }

  const existing = db.cartItems.find(
    (c) => c.user_id === user.user_id && c.product_id === productId && c.size === size && c.status === 'Active'
  );
  if (existing) {
    existing.quantity += quantity;
  } else {
    db.cartItems.push({
      cart_item_id: nextPrefixedId('BAG-', db.cartItems.map((c) => c.cart_item_id), 1),
      user_id: user.user_id,
      product_id: productId,
      size,
      quantity,
      status: 'Active',
    });
  }

  saveDemoDb(db);
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json();
  const cartItemId = String(body.cart_item_id || '');
  const quantity = Number(body.quantity);

  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const { data: item } = await admin
      .from('cart_items')
      .select('cart_item_id')
      .eq('cart_item_id', cartItemId)
      .eq('user_id', user.user_id)
      .eq('status', 'Active')
      .maybeSingle();
    if (!item) return NextResponse.json({ error: 'Item not found.' }, { status: 404 });

    if (quantity <= 0) {
      await admin.from('cart_items').update({ status: 'Inactive' }).eq('cart_item_id', cartItemId);
    } else {
      await admin.from('cart_items').update({ quantity }).eq('cart_item_id', cartItemId);
    }
    return NextResponse.json({ ok: true });
  }

  const db = getDemoDb();
  const item = db.cartItems.find((c) => c.cart_item_id === cartItemId && c.user_id === user.user_id && c.status === 'Active');
  if (!item) return NextResponse.json({ error: 'Item not found.' }, { status: 404 });

  if (quantity <= 0) {
    item.status = 'Inactive';
  } else {
    item.quantity = quantity;
  }
  saveDemoDb(db);
  return NextResponse.json({ ok: true });
}
