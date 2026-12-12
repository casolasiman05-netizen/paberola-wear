'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { AppUser, Product, PurchaseOrder, Supplier } from '@/lib/types';
import { formatBranchName } from '@/lib/branches';
import { AccountSettingsCard, PortalShell, type NavItem, type PortalNotification } from './PortalShell';

export function SupplierPortalClient({
  user,
  supplier,
  purchaseOrders,
  products,
}: {
  user: AppUser;
  supplier: Supplier | null;
  purchaseOrders: PurchaseOrder[];
  products: Product[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState('pos');
  const [poStatusFilter, setPoStatusFilter] = useState('All');
  const [confirmPo, setConfirmPo] = useState<PurchaseOrder | null>(null);
  const [deliveryNote, setDeliveryNote] = useState('');
  const [toast, setToast] = useState('');

  const navItems: NavItem[] = [
    { id: 'pos', label: 'Assigned POs', icon: 'po', badge: purchaseOrders.filter((p) => p.status !== 'Received').length },
  ];

  const notifications: PortalNotification[] = purchaseOrders
    .filter((p) => p.status !== 'Received')
    .map((p) => ({
      id: `sup-${p.po_id}`,
      title: `Open PO · ${p.po_id}`,
      detail: `${formatBranchName(p.branch_id)} · Qty ${p.quantity} (${p.status})`,
      tone: 'info' as const,
    }));

  async function markReceived() {
    if (!confirmPo) return;
    const res = await fetch(`/api/purchase-orders/${confirmPo.po_id}/receive`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ delivery_note: deliveryNote }),
    });
    if (res.ok) {
      setToast(`${confirmPo.po_id} marked as Received`);
      setConfirmPo(null);
      setDeliveryNote('');
      setTimeout(() => setToast(''), 2200);
      router.refresh();
    }
  }

  return (
    <PortalShell
      user={user}
      portalTitle="Supplier Portal"
      navItems={navItems}
      activeTab={tab}
      onTabChange={setTab}
      notifications={notifications}
    >
      {tab === 'pos' && (
        <section className="card">
          <div className="btn-row mb" style={{ justifyContent: 'space-between' }}>
            <div>
              <h3>Assigned purchase orders · {supplier?.supplier_name || user.full_name}</h3>
              <p className="sub">Own POs only. Suppliers cannot edit prices or products.</p>
            </div>
            <div className="seg" role="group" aria-label="Filter PO status">
              {['All', 'Pending', 'Approved', 'Ordered', 'Received'].map((st) => (
                <button
                  key={st}
                  type="button"
                  className={poStatusFilter === st ? 'on' : ''}
                  onClick={() => setPoStatusFilter(st)}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>PO ID</th><th>Branch</th><th>Product</th><th>Qty</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                {purchaseOrders
                  .filter((po) => poStatusFilter === 'All' || po.status === poStatusFilter)
                  .map((po) => {
                  const prod = products.find((p) => p.product_id === po.product_id);
                  return (
                    <tr key={po.po_id}>
                      <td>{po.po_id}</td>
                      <td>{formatBranchName(po.branch_id)}</td>
                      <td>{po.product_id} · {prod?.name}</td>
                      <td>{po.quantity}</td>
                      <td>
                        <span className={`badge ${po.status === 'Received' ? 'b-ok' : 'b-info'}`}>
                          {po.status}
                        </span>
                      </td>
                      <td>
                        {po.status !== 'Received' && (
                          <button className="btn btn-success btn-sm" onClick={() => setConfirmPo(po)}>
                            Mark as received
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'account' && <AccountSettingsCard user={user} onSaved={() => router.refresh()} />}

      {confirmPo && (
        <div className="overlay open" role="alertdialog" aria-modal="true">
          <div className="modal sm">
            <div className="modal-body">
              <h3>Mark {confirmPo.po_id} as received?</h3>
              <p className="sub" style={{ marginTop: 6, marginBottom: 12 }}>
                The purchase order status changes to Received.
              </p>
              <div className="field">
                <label>Delivery / waybill note (optional)</label>
                <input
                  className="input"
                  placeholder="e.g. Waybill #WB-2026-881"
                  value={deliveryNote}
                  onChange={(e) => setDeliveryNote(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-foot">
              <button className="btn btn-secondary" onClick={() => setConfirmPo(null)}>Cancel</button>
              <button className="btn btn-success" onClick={markReceived}>Mark as received</button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </PortalShell>
  );
}
