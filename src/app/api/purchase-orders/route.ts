import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getLiveSupabaseAdmin, nextSupabasePrefixedId } from '@/lib/data';
import { getDemoDb, nextPrefixedId, saveDemoDb } from '@/lib/demo-store';
import type { POStatus } from '@/lib/types';

export async function POST(req: NextRequest) {
  const user = await requireRole(['ROL-002', 'ROL-003']);
  if (!user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const body = await req.json();
  const branchId = String(body.branch_id || user.branch_id || 'BRN-001');
  const supplierId = String(body.supplier_id || '');
  const productId = String(body.product_id || '');
  const quantity = Math.max(1, Number(body.quantity || 0));
  const unitCost = Math.max(0, Number(body.unit_cost || 0));
  const status = (['Draft', 'Pending', 'Approved', 'Ordered'].includes(body.status) ? body.status : 'Ordered') as POStatus;

  if (user.role_id === 'ROL-003' && branchId !== user.branch_id) {
    return NextResponse.json({ error: 'Staff can only create POs for their assigned branch.' }, { status: 403 });
  }
  if (!supplierId || !productId || quantity < 1) {
    return NextResponse.json({ error: 'Supplier, product, and positive quantity are required.' }, { status: 400 });
  }

  const now = new Date().toISOString();
  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const poId = await nextSupabasePrefixedId(admin, 'purchase_orders', 'po_id', 'CLO-PO-');
    const po = {
      po_id: poId,
      org_id: 'ORG-001' as const,
      branch_id: branchId,
      supplier_id: supplierId,
      product_id: productId,
      quantity,
      unit_cost: unitCost,
      total_cost: quantity * unitCost,
      status,
      created_by: user.user_id,
      created_at: now,
      received_at: null,
    };
    const { error } = await admin.from('purchase_orders').insert(po);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ purchaseOrder: po }, { status: 201 });
  }

  const db = getDemoDb();
  const po = {
    po_id: nextPrefixedId('CLO-PO-', db.purchaseOrders.map((p) => p.po_id), 1),
    org_id: 'ORG-001' as const,
    branch_id: branchId,
    supplier_id: supplierId,
    product_id: productId,
    quantity,
    unit_cost: unitCost,
    total_cost: quantity * unitCost,
    status,
    created_by: user.user_id,
    created_at: now,
    received_at: null,
  };

  db.purchaseOrders.push(po);
  saveDemoDb(db);
  return NextResponse.json({ purchaseOrder: po }, { status: 201 });
}
