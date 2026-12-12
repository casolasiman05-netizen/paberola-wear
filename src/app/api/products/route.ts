import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser, requireRole } from '@/lib/auth';
import { getDemoDb, nextPrefixedId, saveDemoDb } from '@/lib/demo-store';
import { getLiveSupabaseAdmin, listProducts, nextSupabasePrefixedId } from '@/lib/data';

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  const includeInactive =
    req.nextUrl.searchParams.get('all') === '1' &&
    user !== null &&
    ['ROL-002', 'ROL-003', 'ROL-004'].includes(user.role_id);

  const products = await listProducts(includeInactive);
  return NextResponse.json({ products });
}

export async function POST(req: NextRequest) {
  const user = await requireRole(['ROL-002']);
  if (!user) return NextResponse.json({ error: 'Only Org Manager (ROL-002) can create products.' }, { status: 403 });

  const body = await req.json();
  const name = String(body.name || '').trim();
  const price = Number(body.price);
  const category = String(body.category || 'Tops').trim();
  const branchId = String(body.branch_id || 'BRN-001');
  const reorderLevel = Math.max(0, Number(body.reorder_level ?? 5));
  const initialStock = Math.max(0, Number(body.initial_stock ?? 10));
  const description = String(body.description || '').trim();
  const colors = Array.isArray(body.colors)
    ? body.colors.map((c: unknown) => String(c).trim()).filter(Boolean)
    : ['Cream', 'Espresso'];
  const gallery = Array.isArray(body.gallery)
    ? body.gallery
        .filter((g: unknown): g is { url: string; color?: string } => Boolean(g && typeof (g as { url?: unknown }).url === 'string'))
        .map((g: { url: string; color?: string }) => ({ url: g.url, color: g.color?.trim() || undefined }))
    : [];
  const imageUrl =
    typeof body.image_url === 'string' && body.image_url.trim()
      ? body.image_url.trim()
      : gallery[0]?.url || null;
  const status = body.status === 'Inactive' ? 'Inactive' : 'Active';

  if (!name || Number.isNaN(price) || price < 0) {
    return NextResponse.json({ error: 'Valid product name and non-negative price are required.' }, { status: 400 });
  }

  const now = new Date().toISOString();
  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const productId = await nextSupabasePrefixedId(admin, 'products', 'product_id', 'CLO-P-');
    const product = {
      product_id: productId,
      org_id: 'ORG-001' as const,
      branch_id: branchId,
      name,
      description: description || null,
      category,
      price,
      reorder_level: reorderLevel,
      sizes: ['XS', 'S', 'M', 'L'],
      colors,
      gallery,
      image_url: imageUrl,
      status: status as 'Active' | 'Inactive',
      created_at: now,
    };

    const { error: prodErr } = await admin.from('products').insert(product);
    if (prodErr) return NextResponse.json({ error: prodErr.message }, { status: 500 });

    const invId = await nextSupabasePrefixedId(admin, 'inventory', 'inventory_id', 'INV-');
    await admin.from('inventory').insert({
      inventory_id: invId,
      org_id: 'ORG-001',
      branch_id: branchId,
      product_id: productId,
      quantity: initialStock,
      reserved_qty: 0,
      reorder_level: reorderLevel,
      updated_at: now,
    });

    return NextResponse.json({ product }, { status: 201 });
  }

  const db = getDemoDb();
  const productId = nextPrefixedId('CLO-P-', db.products.map((p) => p.product_id), 1);

  const product = {
    product_id: productId,
    org_id: 'ORG-001' as const,
    branch_id: branchId,
    name,
    description: description || null,
    category,
    price,
    reorder_level: reorderLevel,
    sizes: ['XS', 'S', 'M', 'L'],
    colors,
    gallery,
    image_url: imageUrl,
    status: status as 'Active' | 'Inactive',
    created_at: now,
  };

  db.products.push(product);
  db.inventory.push({
    inventory_id: nextPrefixedId('INV-', db.inventory.map((i) => i.inventory_id), 1),
    org_id: 'ORG-001',
    branch_id: branchId,
    product_id: productId,
    quantity: initialStock,
    reserved_qty: 0,
    reorder_level: reorderLevel,
    updated_at: now,
  });

  saveDemoDb(db);
  return NextResponse.json({ product }, { status: 201 });
}
