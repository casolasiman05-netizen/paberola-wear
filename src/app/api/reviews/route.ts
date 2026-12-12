import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { ensureCustomerForUser, getLiveSupabaseAdmin, nextSupabasePrefixedId } from '@/lib/data';
import { getDemoDb, nextPrefixedId, saveDemoDb } from '@/lib/demo-store';

export async function GET(req: NextRequest) {
  const productId = req.nextUrl.searchParams.get('product_id');

  const admin = getLiveSupabaseAdmin();
  if (admin) {
    let q = admin.from('product_reviews').select('*').eq('status', 'Active').order('created_at', { ascending: false });
    if (productId) q = q.eq('product_id', productId);
    const { data } = await q;
    return NextResponse.json({ reviews: data || [] });
  }

  const db = getDemoDb();
  const reviews = (db.reviews || []).filter(
    (r) => r.status === 'Active' && (!productId || r.product_id === productId)
  );
  return NextResponse.json({ reviews });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Please sign in to post a review.' }, { status: 401 });
  }

  const body = await req.json();
  const productId = String(body.product_id || '').trim();
  const orderId = body.order_id ? String(body.order_id).trim() : null;
  const rating = Math.min(5, Math.max(1, Number(body.rating || 5)));
  const comment = String(body.comment || '').trim();

  if (!productId || !comment) {
    return NextResponse.json({ error: 'Product and review comment are required.' }, { status: 400 });
  }

  const now = new Date().toISOString();
  const customer = await ensureCustomerForUser(user);
  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const { data: completedOrders } = await admin
      .from('orders')
      .select('order_id')
      .eq('customer_id', customer.customer_id)
      .eq('status', 'Completed');

    const completedIds = (completedOrders || []).map((o) => o.order_id);
    let matchedCompletedOrderId: string | null = null;
    if (completedIds.length > 0) {
      const { data: matchItem } = await admin
        .from('order_items')
        .select('order_id')
        .in('order_id', completedIds)
        .eq('product_id', productId)
        .limit(1)
        .maybeSingle();
      matchedCompletedOrderId = matchItem?.order_id || null;
    }

    if (!matchedCompletedOrderId) {
      return NextResponse.json(
        { error: 'You can only review products from a Completed order.' },
        { status: 403 }
      );
    }

    const reviewId = await nextSupabasePrefixedId(admin, 'product_reviews', 'review_id', 'REV-');
    const review = {
      review_id: reviewId,
      product_id: productId,
      order_id: orderId || matchedCompletedOrderId,
      user_id: user.user_id,
      author_name: user.full_name,
      rating,
      comment,
      status: 'Active' as const,
      created_at: now,
    };
    const { error } = await admin.from('product_reviews').insert(review);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ review }, { status: 201 });
  }

  const db = getDemoDb();
  const completedOrderIds = db.orders
    .filter((o) => o.customer_id === customer.customer_id && o.status === 'Completed')
    .map((o) => o.order_id);

  const matchedCompletedOrderId =
    completedOrderIds.find((oid) =>
      db.orderItems.some((it) => it.order_id === oid && it.product_id === productId)
    ) || null;

  if (!matchedCompletedOrderId) {
    return NextResponse.json(
      { error: 'You can only review products from a Completed order.' },
      { status: 403 }
    );
  }

  if (!db.reviews) db.reviews = [];

  const review = {
    review_id: nextPrefixedId('REV-', db.reviews.map((r) => r.review_id), 1),
    product_id: productId,
    order_id: orderId || matchedCompletedOrderId,
    user_id: user.user_id,
    author_name: user.full_name,
    rating,
    comment,
    status: 'Active' as const,
    created_at: now,
  };

  db.reviews.unshift(review);
  saveDemoDb(db);
  return NextResponse.json({ review }, { status: 201 });
}
