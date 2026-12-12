import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getLiveSupabaseAdmin, nextSupabasePrefixedId } from '@/lib/data';
import { getDemoDb, nextPrefixedId, saveDemoDb } from '@/lib/demo-store';

export async function POST(req: NextRequest) {
  const user = await requireRole(['ROL-002', 'ROL-003']);
  if (!user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const body = await req.json();
  const branchId = String(body.branch_id || user.branch_id || 'BRN-001');
  const productId = String(body.product_id || '');
  const delta = Number(body.quantity_delta || 0);
  const movementType = (['IN', 'OUT', 'ADJUSTMENT'].includes(body.movement_type) ? body.movement_type : 'ADJUSTMENT') as
    | 'IN'
    | 'OUT'
    | 'ADJUSTMENT';
  const notes = String(body.notes || '').trim();

  if (user.role_id === 'ROL-003' && branchId !== user.branch_id) {
    return NextResponse.json({ error: 'Staff can only adjust inventory in their assigned branch.' }, { status: 403 });
  }
  if (!productId || !Number.isFinite(delta) || delta === 0) {
    return NextResponse.json({ error: 'Product and non-zero quantity change are required.' }, { status: 400 });
  }

  const now = new Date().toISOString();
  const admin = getLiveSupabaseAdmin();
  if (admin) {
    let { data: inv } = await admin
      .from('inventory')
      .select('*')
      .eq('branch_id', branchId)
      .eq('product_id', productId)
      .maybeSingle();

    if (!inv) {
      if (delta < 0) return NextResponse.json({ error: 'Stock cannot go below 0.' }, { status: 400 });
      const invId = await nextSupabasePrefixedId(admin, 'inventory', 'inventory_id', 'INV-');
      const { data: created, error } = await admin
        .from('inventory')
        .insert({
          inventory_id: invId,
          org_id: 'ORG-001',
          branch_id: branchId,
          product_id: productId,
          quantity: delta,
          reserved_qty: 0,
          reorder_level: 5,
          updated_at: now,
        })
        .select('*')
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      inv = created;
    } else {
      const nextQty = Number(inv.quantity) + delta;
      if (nextQty < 0) {
        return NextResponse.json({ error: 'Stock cannot go below 0.' }, { status: 400 });
      }
      const { data: updated, error } = await admin
        .from('inventory')
        .update({ quantity: nextQty, updated_at: now })
        .eq('inventory_id', inv.inventory_id)
        .select('*')
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      inv = updated;
    }

    const movId = await nextSupabasePrefixedId(admin, 'stock_movements', 'movement_id', 'MOV-');
    await admin.from('stock_movements').insert({
      movement_id: movId,
      org_id: 'ORG-001',
      branch_id: branchId,
      product_id: productId,
      movement_type: movementType,
      quantity_delta: delta,
      reference_id: null,
      notes: notes || `Manual ${movementType}`,
      created_by: user.user_id,
      created_at: now,
    });

    return NextResponse.json({ inventory: inv });
  }

  const db = getDemoDb();
  let inv = db.inventory.find((i) => i.branch_id === branchId && i.product_id === productId);
  if (!inv) {
    inv = {
      inventory_id: nextPrefixedId('INV-', db.inventory.map((i) => i.inventory_id), 1),
      org_id: 'ORG-001',
      branch_id: branchId,
      product_id: productId,
      quantity: 0,
      reserved_qty: 0,
      reorder_level: 5,
      updated_at: now,
    };
    db.inventory.push(inv);
  }

  const nextQty = inv.quantity + delta;
  if (nextQty < 0) {
    return NextResponse.json({ error: 'Stock cannot go below 0.' }, { status: 400 });
  }

  inv.quantity = nextQty;
  inv.updated_at = now;

  db.stockMovements.push({
    movement_id: nextPrefixedId('MOV-', db.stockMovements.map((m) => m.movement_id), 1),
    org_id: 'ORG-001',
    branch_id: branchId,
    product_id: productId,
    movement_type: movementType,
    quantity_delta: delta,
    reference_id: null,
    notes: notes || `Manual ${movementType}`,
    created_by: user.user_id,
    created_at: now,
  });

  saveDemoDb(db);
  return NextResponse.json({ inventory: inv });
}
