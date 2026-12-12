import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getLiveSupabaseAdmin, nextSupabasePrefixedId } from '@/lib/data';
import { getDemoDb, nextPrefixedId, saveDemoDb } from '@/lib/demo-store';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ poId: string }> }
) {
  const user = await requireRole(['ROL-002', 'ROL-003', 'ROL-005']);
  if (!user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  let deliveryNote = '';
  try {
    const body = await req.json();
    deliveryNote = typeof body?.delivery_note === 'string' ? body.delivery_note.trim() : '';
  } catch {
    // Optional body
  }

  const { poId } = await params;
  const now = new Date().toISOString();

  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const { data: po } = await admin.from('purchase_orders').select('*').eq('po_id', poId).maybeSingle();
    if (!po) return NextResponse.json({ error: 'Purchase order not found.' }, { status: 404 });

    if (user.role_id === 'ROL-003' && po.branch_id !== user.branch_id) {
      return NextResponse.json({ error: 'Staff can only receive POs for their assigned branch.' }, { status: 403 });
    }
    if (user.role_id === 'ROL-005') {
      const { data: supplier } = await admin
        .from('suppliers')
        .select('supplier_id')
        .eq('user_id', user.user_id)
        .maybeSingle();
      if (!supplier || po.supplier_id !== supplier.supplier_id) {
        return NextResponse.json({ error: 'Suppliers can only update their own assigned POs.' }, { status: 403 });
      }
    }
    if (po.status === 'Received') {
      return NextResponse.json({ po, message: 'Already marked as Received.' });
    }

    const { data: updatedPo, error: poErr } = await admin
      .from('purchase_orders')
      .update({ status: 'Received', received_at: now })
      .eq('po_id', poId)
      .select('*')
      .single();
    if (poErr) return NextResponse.json({ error: poErr.message }, { status: 500 });

    const qty = Number(po.quantity);
    const { data: inv } = await admin
      .from('inventory')
      .select('*')
      .eq('branch_id', po.branch_id)
      .eq('product_id', po.product_id)
      .maybeSingle();

    if (!inv) {
      const invId = await nextSupabasePrefixedId(admin, 'inventory', 'inventory_id', 'INV-');
      await admin.from('inventory').insert({
        inventory_id: invId,
        org_id: 'ORG-001',
        branch_id: po.branch_id,
        product_id: po.product_id,
        quantity: qty,
        reserved_qty: 0,
        reorder_level: 5,
        updated_at: now,
      });
    } else {
      await admin
        .from('inventory')
        .update({ quantity: Number(inv.quantity) + qty, updated_at: now })
        .eq('inventory_id', inv.inventory_id);
    }

    const movId = await nextSupabasePrefixedId(admin, 'stock_movements', 'movement_id', 'MOV-');
    await admin.from('stock_movements').insert({
      movement_id: movId,
      org_id: 'ORG-001',
      branch_id: po.branch_id,
      product_id: po.product_id,
      movement_type: 'IN',
      quantity_delta: qty,
      reference_id: po.po_id,
      notes: deliveryNote ? `PO ${po.po_id} marked Received · ${deliveryNote}` : `PO ${po.po_id} marked Received`,
      created_by: user.user_id,
      created_at: now,
    });

    return NextResponse.json({ po: updatedPo });
  }

  const db = getDemoDb();
  const po = db.purchaseOrders.find((p) => p.po_id === poId);
  if (!po) return NextResponse.json({ error: 'Purchase order not found.' }, { status: 404 });

  if (user.role_id === 'ROL-003' && po.branch_id !== user.branch_id) {
    return NextResponse.json({ error: 'Staff can only receive POs for their assigned branch.' }, { status: 403 });
  }
  if (user.role_id === 'ROL-005') {
    const supplier = db.suppliers.find((s) => s.user_id === user.user_id);
    if (!supplier || po.supplier_id !== supplier.supplier_id) {
      return NextResponse.json({ error: 'Suppliers can only update their own assigned POs.' }, { status: 403 });
    }
  }

  if (po.status === 'Received') {
    return NextResponse.json({ po, message: 'Already marked as Received.' });
  }

  po.status = 'Received';
  po.received_at = now;

  let inv = db.inventory.find((i) => i.branch_id === po.branch_id && i.product_id === po.product_id);
  if (!inv) {
    inv = {
      inventory_id: nextPrefixedId('INV-', db.inventory.map((i) => i.inventory_id), 1),
      org_id: 'ORG-001',
      branch_id: po.branch_id,
      product_id: po.product_id,
      quantity: 0,
      reserved_qty: 0,
      reorder_level: 5,
      updated_at: now,
    };
    db.inventory.push(inv);
  }
  inv.quantity += po.quantity;
  inv.updated_at = now;

  db.stockMovements.push({
    movement_id: nextPrefixedId('MOV-', db.stockMovements.map((m) => m.movement_id), 1),
    org_id: 'ORG-001',
    branch_id: po.branch_id,
    product_id: po.product_id,
    movement_type: 'IN',
    quantity_delta: po.quantity,
    reference_id: po.po_id,
    notes: deliveryNote ? `PO ${po.po_id} marked Received · ${deliveryNote}` : `PO ${po.po_id} marked Received`,
    created_by: user.user_id,
    created_at: now,
  });

  saveDemoDb(db);
  return NextResponse.json({ po });
}
