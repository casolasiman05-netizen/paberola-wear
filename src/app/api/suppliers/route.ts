import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getLiveSupabaseAdmin, nextSupabasePrefixedId } from '@/lib/data';
import { getDemoDb, nextPrefixedId, saveDemoDb } from '@/lib/demo-store';

export async function POST(req: NextRequest) {
  const user = await requireRole(['ROL-002']);
  if (!user) return NextResponse.json({ error: 'Only Org Manager (ROL-002) can manage suppliers.' }, { status: 403 });

  const body = await req.json();
  const supplierName = String(body.supplier_name || '').trim();
  const contactInfo = String(body.contact_info || '').trim();
  if (!supplierName) return NextResponse.json({ error: 'Supplier name is required.' }, { status: 400 });

  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const supplierId = await nextSupabasePrefixedId(admin, 'suppliers', 'supplier_id', 'CLO-SUP-');
    const supplier = {
      supplier_id: supplierId,
      org_id: 'ORG-001' as const,
      user_id: null,
      supplier_name: supplierName,
      contact_info: contactInfo || null,
      status: 'Active' as const,
    };
    const { error } = await admin.from('suppliers').insert(supplier);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ supplier }, { status: 201 });
  }

  const db = getDemoDb();
  const supplier = {
    supplier_id: nextPrefixedId('CLO-SUP-', db.suppliers.map((s) => s.supplier_id), 1),
    org_id: 'ORG-001' as const,
    user_id: null,
    supplier_name: supplierName,
    contact_info: contactInfo || null,
    status: 'Active' as const,
  };
  db.suppliers.push(supplier);
  saveDemoDb(db);
  return NextResponse.json({ supplier }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const user = await requireRole(['ROL-002']);
  if (!user) return NextResponse.json({ error: 'Only Org Manager (ROL-002) can edit suppliers.' }, { status: 403 });

  const body = await req.json();
  const supplierId = String(body.supplier_id || '');
  const patch: Record<string, unknown> = {};
  if (typeof body.supplier_name === 'string' && body.supplier_name.trim()) {
    patch.supplier_name = body.supplier_name.trim();
  }
  if (typeof body.contact_info === 'string') {
    patch.contact_info = body.contact_info.trim() || null;
  }
  if (body.status === 'Active' || body.status === 'Inactive') {
    patch.status = body.status;
  }

  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const { data: updated, error } = await admin
      .from('suppliers')
      .update(patch)
      .eq('supplier_id', supplierId)
      .select('*')
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!updated) return NextResponse.json({ error: 'Supplier not found.' }, { status: 404 });
    return NextResponse.json({ supplier: updated });
  }

  const db = getDemoDb();
  const supplier = db.suppliers.find((s) => s.supplier_id === supplierId);
  if (!supplier) return NextResponse.json({ error: 'Supplier not found.' }, { status: 404 });

  Object.assign(supplier, patch);
  saveDemoDb(db);
  return NextResponse.json({ supplier });
}
