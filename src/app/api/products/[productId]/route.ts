import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getLiveSupabaseAdmin } from '@/lib/data';
import { getDemoDb, saveDemoDb } from '@/lib/demo-store';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ productId: string }> }
) {
  const user = await requireRole(['ROL-002']);
  if (!user) return NextResponse.json({ error: 'Only Org Manager (ROL-002) can update products.' }, { status: 403 });

  const { productId } = await params;
  const body = await req.json();

  const patch: Record<string, unknown> = {};
  if (typeof body.name === 'string' && body.name.trim()) patch.name = body.name.trim();
  if (typeof body.description === 'string') patch.description = body.description.trim() || null;
  if (typeof body.category === 'string' && body.category.trim()) patch.category = body.category.trim();
  if (typeof body.price === 'number' && body.price >= 0) patch.price = body.price;
  if (typeof body.reorder_level === 'number' && body.reorder_level >= 0) patch.reorder_level = body.reorder_level;
  if (Array.isArray(body.colors)) {
    patch.colors = body.colors.map((c: unknown) => String(c).trim()).filter(Boolean);
  }
  if (Array.isArray(body.gallery)) {
    const normalizedGallery = body.gallery
      .filter((g: unknown): g is { url: string; color?: string } => Boolean(g && typeof (g as { url?: unknown }).url === 'string'))
      .map((g: { url: string; color?: string }) => ({ url: g.url, color: g.color?.trim() || undefined }));
    patch.gallery = normalizedGallery;
    patch.image_url = normalizedGallery[0]?.url || null;
  }
  if (body.image_url === null) patch.image_url = null;
  else if (typeof body.image_url === 'string') patch.image_url = body.image_url.trim() || null;
  if (body.status === 'Active' || body.status === 'Inactive') patch.status = body.status;

  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const { data: updated, error } = await admin
      .from('products')
      .update(patch)
      .eq('product_id', productId)
      .select('*')
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!updated) return NextResponse.json({ error: 'Product not found.' }, { status: 404 });
    return NextResponse.json({ product: updated });
  }

  const db = getDemoDb();
  const product = db.products.find((p) => p.product_id === productId);
  if (!product) return NextResponse.json({ error: 'Product not found.' }, { status: 404 });

  Object.assign(product, patch);
  saveDemoDb(db);
  return NextResponse.json({ product });
}
