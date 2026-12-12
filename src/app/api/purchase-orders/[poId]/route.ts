import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getLiveSupabaseAdmin } from '@/lib/data';
import { getDemoDb, saveDemoDb } from '@/lib/demo-store';
import type { POStatus } from '@/lib/types';

const ALLOWED_STATUSES: POStatus[] = ['Draft', 'Pending', 'Approved', 'Ordered'];

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ poId: string }> }
) {
  const user = await requireRole(['ROL-002']);
  if (!user) return NextResponse.json({ error: 'Only Org Manager (ROL-002) can update PO status.' }, { status: 403 });

  const { poId } = await params;
  const body = await req.json();
  const nextStatus = String(body.status || '') as POStatus;
  if (!ALLOWED_STATUSES.includes(nextStatus)) {
    return NextResponse.json({ error: 'Use /receive to mark a PO as Received.' }, { status: 400 });
  }

  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const { data: po } = await admin.from('purchase_orders').select('*').eq('po_id', poId).maybeSingle();
    if (!po) return NextResponse.json({ error: 'Purchase order not found.' }, { status: 404 });
    if (po.status === 'Received') {
      return NextResponse.json({ error: 'Received POs cannot be reverted.' }, { status: 400 });
    }
    const { data: updated, error } = await admin
      .from('purchase_orders')
      .update({ status: nextStatus })
      .eq('po_id', poId)
      .select('*')
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ po: updated });
  }

  const db = getDemoDb();
  const po = db.purchaseOrders.find((p) => p.po_id === poId);
  if (!po) return NextResponse.json({ error: 'Purchase order not found.' }, { status: 404 });
  if (po.status === 'Received') {
    return NextResponse.json({ error: 'Received POs cannot be reverted.' }, { status: 400 });
  }

  po.status = nextStatus;
  saveDemoDb(db);
  return NextResponse.json({ po });
}
