import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getLiveSupabaseAdmin, nextSupabasePrefixedId } from '@/lib/data';
import { getDemoDb, nextPrefixedId, saveDemoDb } from '@/lib/demo-store';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ productIds: [] });

  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const { data } = await admin
      .from('wishlist_items')
      .select('product_id')
      .eq('user_id', user.user_id)
      .eq('status', 'Active');
    return NextResponse.json({ productIds: (data || []).map((w) => w.product_id) });
  }

  const db = getDemoDb();
  const productIds = db.wishlistItems
    .filter((w) => w.user_id === user.user_id && w.status === 'Active')
    .map((w) => w.product_id);

  return NextResponse.json({ productIds });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Please sign in to save items.' }, { status: 401 });
  }

  const body = await req.json();
  const productId = String(body.product_id || '');

  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const { data: existing } = await admin
      .from('wishlist_items')
      .select('*')
      .eq('user_id', user.user_id)
      .eq('product_id', productId)
      .maybeSingle();

    if (existing) {
      const nextStatus = existing.status === 'Active' ? 'Inactive' : 'Active';
      await admin
        .from('wishlist_items')
        .update({ status: nextStatus })
        .eq('wishlist_id', existing.wishlist_id);
      return NextResponse.json({ saved: nextStatus === 'Active' });
    }

    const wishlistId = await nextSupabasePrefixedId(admin, 'wishlist_items', 'wishlist_id', 'WSH-');
    await admin.from('wishlist_items').insert({
      wishlist_id: wishlistId,
      user_id: user.user_id,
      product_id: productId,
      status: 'Active',
    });
    return NextResponse.json({ saved: true });
  }

  const db = getDemoDb();
  const existing = db.wishlistItems.find((w) => w.user_id === user.user_id && w.product_id === productId);
  if (existing) {
    existing.status = existing.status === 'Active' ? 'Inactive' : 'Active';
    saveDemoDb(db);
    return NextResponse.json({ saved: existing.status === 'Active' });
  }

  db.wishlistItems.push({
    wishlist_id: nextPrefixedId('WSH-', db.wishlistItems.map((w) => w.wishlist_id), 1),
    user_id: user.user_id,
    product_id: productId,
    status: 'Active',
  });
  saveDemoDb(db);
  return NextResponse.json({ saved: true });
}
