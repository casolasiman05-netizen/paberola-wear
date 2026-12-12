'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import type {
  AppUser,
  Customer,
  FulfillmentStatus,
  InventoryItem,
  Order,
  PaymentLog,
  Product,
  PurchaseOrder,
  StockMovement,
} from '@/lib/types';
import { AccountSettingsCard, PortalShell, type NavItem, type PortalNotification } from './PortalShell';
import { downloadCsv } from '@/lib/csv-export';
import { formatBranchName } from '@/lib/branches';
import { formatCurrency } from '@/lib/format';

export function StaffPortalClient({
  user,
  products,
  inventory,
  movements,
  purchaseOrders,
  onlineOrders,
  customers = [],
  paymentLogs = [],
}: {
  user: AppUser;
  products: Product[];
  inventory: InventoryItem[];
  movements: StockMovement[];
  purchaseOrders: PurchaseOrder[];
  onlineOrders: Order[];
  customers?: Customer[];
  paymentLogs?: PaymentLog[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState('inventory');
  const [toast, setToast] = useState('');
  const [invSearch, setInvSearch] = useState('');
  const [invAlertFilter, setInvAlertFilter] = useState('All');
  const [poStatusFilter, setPoStatusFilter] = useState('All');
  const [orderStatusFilter, setOrderStatusFilter] = useState('All');
  const [orderYearFilter, setOrderYearFilter] = useState('All');
  const [orderDateFilter, setOrderDateFilter] = useState('');
  const [logDateFilter, setLogDateFilter] = useState('');
  const [viewOrderTarget, setViewOrderTarget] = useState<Order | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<InventoryItem | null>(null);
  const [delta, setDelta] = useState('5');
  const [notes, setNotes] = useState('');

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2200);
    router.refresh();
  };

  const navItems: NavItem[] = [
    { id: 'inventory', label: 'Inventory', icon: 'inventory' },
    { id: 'pos', label: 'Purchase Orders', icon: 'po', badge: purchaseOrders.filter((p) => p.status !== 'Received').length },
    { id: 'orders', label: 'Online Orders', icon: 'orders', badge: onlineOrders.filter((o) => o.status !== 'Cancelled' && o.fulfillment_status !== 'Delivered').length },
    { id: 'logs', label: 'Payment Logs', icon: 'logs' },
  ];

  const notifications: PortalNotification[] = [
    ...inventory
      .filter((i) => i.quantity <= i.reorder_level)
      .map((i) => ({
        id: `low-${i.inventory_id}`,
        title: `Low stock · ${i.product_id}`,
        detail: `${i.quantity} left (reorder at ${i.reorder_level})`,
        tone: 'warn' as const,
      })),
    ...onlineOrders
      .filter((o) => o.status !== 'Cancelled' && o.fulfillment_status === 'Placed')
      .map((o) => ({
        id: `ord-${o.order_id}`,
        title: `New online order · ${o.order_id}`,
        detail: `Ready to confirm`,
        tone: 'info' as const,
      })),
  ];

  async function adjustStock(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustTarget) return;
    const res = await fetch('/api/inventory/adjust', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        branch_id: user.branch_id,
        product_id: adjustTarget.product_id,
        quantity_delta: Number(delta),
        movement_type: Number(delta) >= 0 ? 'IN' : 'OUT',
        notes,
      }),
    });
    if (res.ok) {
      setAdjustTarget(null);
      setNotes('');
      notify('Branch stock updated');
    }
  }

  async function receivePO(poId: string) {
    const res = await fetch(`/api/purchase-orders/${poId}/receive`, { method: 'POST' });
    if (res.ok) notify(`PO ${poId} received & stock incremented`);
  }

  async function updateFulfillment(orderId: string, nextStatus: FulfillmentStatus) {
    const res = await fetch(`/api/orders/${orderId}/fulfill`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fulfillment_status: nextStatus }),
    });
    if (res.ok) notify(`Order ${orderId} marked ${nextStatus}`);
  }

  return (
    <PortalShell
      user={user}
      portalTitle={`Staff · ${formatBranchName(user.branch_id)}`}
      navItems={navItems}
      activeTab={tab}
      onTabChange={setTab}
      notifications={notifications}
    >
      {tab === 'inventory' && (
        <>
          <div className="btn-row" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <div className="page-head">
              <h1>Branch inventory · {formatBranchName(user.branch_id)}</h1>
              <p>Branch-scoped stock and stock movements (no POS access)</p>
            </div>
            <button
              className="btn btn-secondary"
              onClick={() => {
                downloadCsv(
                  `celeste-branch-inventory-${user.branch_id}.csv`,
                  ['Inventory ID', 'Product ID', 'Product Name', 'Available', 'Reserved', 'Reorder Level'],
                  inventory.map((i) => {
                    const p = products.find((x) => x.product_id === i.product_id);
                    return [i.inventory_id, i.product_id, p?.name || '', i.quantity, i.reserved_qty, i.reorder_level];
                  })
                );
                notify('Branch inventory report downloaded');
              }}
            >
              Download report (CSV)
            </button>
          </div>
          <section className="grid-3">
            <div className="card stat hero">
              <div className="sub">Branch SKUs ({formatBranchName(user.branch_id)})</div>
              <div className="val">{inventory.length}</div>
              <span className="delta">Active inventory items</span>
            </div>
            <div className="card stat">
              <div className="sub">Low-stock alerts</div>
              <div className="val">{inventory.filter((i) => i.quantity <= i.reorder_level).length}</div>
              <span className="delta" style={{ color: 'var(--warn)' }}>Needs restock</span>
            </div>
            <div className="card stat">
              <div className="sub">Online orders to fulfill</div>
              <div className="val">{onlineOrders.filter((o) => o.status !== 'Cancelled' && o.fulfillment_status !== 'Delivered').length}</div>
              <span className="delta">{purchaseOrders.filter((p) => p.status !== 'Received').length} open POs</span>
            </div>
          </section>
          <section className="card">
            <div className="btn-row mb" style={{ justifyContent: 'space-between' }}>
              <h3>Stock levels</h3>
              <div className="btn-row">
                <input
                  className="input"
                  style={{ width: 170, height: 34 }}
                  placeholder="Search product..."
                  value={invSearch}
                  onChange={(e) => setInvSearch(e.target.value)}
                />
                <div className="seg" role="group" aria-label="Filter stock alert">
                  {[
                    { id: 'All', label: 'All' },
                    { id: 'Low', label: 'Low stock' },
                    { id: 'Healthy', label: 'Healthy' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={invAlertFilter === opt.id ? 'on' : ''}
                      onClick={() => setInvAlertFilter(opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="table-wrap" style={{ marginTop: 12 }}>
              <table>
                <thead>
                  <tr><th>Product</th><th>Available</th><th>Reserved</th><th>Reorder level</th><th>Status</th><th></th></tr>
                </thead>
                <tbody>
                  {inventory
                    .filter((inv) => {
                      const p = products.find((x) => x.product_id === inv.product_id);
                      const low = inv.quantity <= inv.reorder_level;
                      const matchAlert = invAlertFilter === 'All' || (invAlertFilter === 'Low' && low) || (invAlertFilter === 'Healthy' && !low);
                      const matchQ = !invSearch.trim() || inv.product_id.toLowerCase().includes(invSearch.toLowerCase()) || (p?.name || '').toLowerCase().includes(invSearch.toLowerCase());
                      return matchAlert && matchQ;
                    })
                    .map((inv) => {
                    const p = products.find((x) => x.product_id === inv.product_id);
                    const low = inv.quantity <= inv.reorder_level;
                    return (
                      <tr key={inv.inventory_id}>
                        <td>{inv.product_id} · {p?.name}</td>
                        <td>{inv.quantity}</td>
                        <td>{inv.reserved_qty}</td>
                        <td>{inv.reorder_level}</td>
                        <td><span className={`badge ${low ? 'b-warn' : 'b-ok'}`}>{low ? 'Low stock' : 'Healthy'}</span></td>
                        <td>
                          <button className="btn btn-secondary btn-sm" onClick={() => setAdjustTarget(inv)}>
                            Adjust stock
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card">
            <h3>Stock movements</h3>
            <div className="table-wrap" style={{ marginTop: 12 }}>
              <table>
                <thead>
                  <tr><th>Movement</th><th>Product</th><th>Type</th><th>Delta</th><th>Reference</th><th>Notes</th></tr>
                </thead>
                <tbody>
                  {movements.map((m) => (
                    <tr key={m.movement_id}>
                      <td>{m.movement_id}</td>
                      <td>{m.product_id}</td>
                      <td><span className="badge b-info">{m.movement_type}</span></td>
                      <td>{m.quantity_delta > 0 ? `+${m.quantity_delta}` : m.quantity_delta}</td>
                      <td>{m.reference_id || '—'}</td>
                      <td>{m.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {tab === 'pos' && (
        <section className="card">
          <div className="btn-row mb" style={{ justifyContent: 'space-between' }}>
            <div>
              <h3>Branch purchase orders · {formatBranchName(user.branch_id)}</h3>
              <p className="sub">Receive incoming stock from suppliers</p>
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
                <tr><th>PO ID</th><th>Supplier</th><th>Product</th><th>Qty</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                {purchaseOrders
                  .filter((po) => poStatusFilter === 'All' || po.status === poStatusFilter)
                  .map((po) => (
                  <tr key={po.po_id}>
                    <td>{po.po_id}</td>
                    <td>{po.supplier_id}</td>
                    <td>{po.product_id}</td>
                    <td>{po.quantity}</td>
                    <td><span className={`badge ${po.status === 'Received' ? 'b-ok' : 'b-info'}`}>{po.status}</span></td>
                    <td>
                      {po.status !== 'Received' && (
                        <button className="btn btn-success btn-sm" onClick={() => receivePO(po.po_id)}>
                          Receive items
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'orders' && (
        <section className="card">
          <div style={{ display: 'grid', gap: 10, marginBottom: 14 }}>
            <div className="btn-row" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3>Online orders · {formatBranchName(user.branch_id)}</h3>
                <p className="sub">Confirm and fulfill customer online orders</p>
              </div>
              <div className="btn-row" style={{ gap: 8 }}>
                <input
                  type="date"
                  className="input"
                  style={{ width: 150, height: 34 }}
                  value={orderDateFilter}
                  onChange={(e) => setOrderDateFilter(e.target.value)}
                  aria-label="Filter online orders by date"
                />
                {orderDateFilter && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOrderDateFilter('')}>
                    ✕
                  </button>
                )}
                <div className="seg" role="group" aria-label="Filter order year">
                  {['All', ...Array.from(new Set(onlineOrders.map((o) => String(new Date(o.created_at).getFullYear())))).sort((a, b) => Number(b) - Number(a))].map((yr) => (
                    <button
                      key={yr}
                      type="button"
                      className={orderYearFilter === yr ? 'on' : ''}
                      onClick={() => setOrderYearFilter(yr)}
                    >
                      {yr === 'All' ? 'All years' : yr}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="btn-row" style={{ justifyContent: 'flex-start' }}>
              <div className="seg" role="group" aria-label="Filter fulfillment">
                {['All', 'Placed', 'Confirmed', 'Packed', 'Delivered'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={orderStatusFilter === st ? 'on' : ''}
                    onClick={() => setOrderStatusFilter(st)}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Order ID</th><th>Date</th><th>Customer</th><th>Items</th><th>Payment</th><th>Status</th><th>Fulfillment</th><th>Total</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {onlineOrders
                  .filter((o) => {
                    const matchStatus = orderStatusFilter === 'All' || o.fulfillment_status === orderStatusFilter;
                    const matchYear = orderYearFilter === 'All' || String(new Date(o.created_at).getFullYear()) === orderYearFilter;
                    const matchDate = !orderDateFilter || new Date(o.created_at).toLocaleDateString('en-CA') === orderDateFilter;
                    return matchStatus && matchYear && matchDate;
                  })
                  .map((o) => {
                    const cust = customers.find((c) => c.customer_id === o.customer_id);
                    const recipientName = o.shipping_address?.full_name || cust?.full_name || o.customer_id;
                    const recipientContact = o.shipping_address?.contact_no || cust?.contact_no || cust?.email || '—';
                    const items = o.items || [];
                    const totalQty = items.reduce((s, it) => s + it.quantity, 0);
                    const firstItemName = items[0]?.product_name || '—';
                    return (
                      <tr key={o.order_id}>
                        <td>{o.order_id}</td>
                        <td>{new Date(o.created_at).toLocaleDateString()}</td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{recipientName}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{recipientContact}</div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600 }}>
                            {totalQty} {totalQty === 1 ? 'item' : 'items'}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--muted)', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {firstItemName}{items.length > 1 ? ` +${items.length - 1} more` : ''}
                          </div>
                        </td>
                        <td>{o.payment_method}{o.ewallet_provider ? ` (${o.ewallet_provider})` : ''}</td>
                        <td><span className={`badge ${o.status === 'Completed' ? 'b-ok' : o.status === 'Cancelled' ? 'b-bad' : 'b-warn'}`}>{o.status}</span></td>
                        <td><span className="badge b-info">{o.fulfillment_status}</span></td>
                        <td>{formatCurrency(o.total_amount)}</td>
                        <td>
                          <div className="btn-row">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setViewOrderTarget(o)}
                            >
                              Details
                            </button>
                            {o.status !== 'Cancelled' && o.fulfillment_status === 'Placed' && (
                              <button className="btn btn-primary btn-sm" onClick={() => updateFulfillment(o.order_id, 'Confirmed')}>
                                Confirm
                              </button>
                            )}
                            {o.status !== 'Cancelled' && o.fulfillment_status === 'Confirmed' && (
                              <button className="btn btn-primary btn-sm" onClick={() => updateFulfillment(o.order_id, 'Packed')}>
                                Pack
                              </button>
                            )}
                            {o.status !== 'Cancelled' && o.fulfillment_status === 'Packed' && (
                              <button className="btn btn-success btn-sm" onClick={() => updateFulfillment(o.order_id, 'Delivered')}>
                                Fulfill / Deliver
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'logs' && (
        <section className="card">
          <div className="btn-row mb" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h3>Payment logs · {formatBranchName(user.branch_id)}</h3>
              <p className="sub">Read-only E-wallet &amp; Cash payment logs for your branch</p>
            </div>
            <div className="btn-row" style={{ gap: 8 }}>
              <input
                type="date"
                className="input"
                style={{ width: 150, height: 34 }}
                value={logDateFilter}
                onChange={(e) => setLogDateFilter(e.target.value)}
                aria-label="Filter payment logs by date"
              />
              {logDateFilter && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLogDateFilter('')}>
                  ✕
                </button>
              )}
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Log ID</th><th>Order ID</th><th>Reference</th><th>Event</th><th>Status</th><th>Date</th></tr>
              </thead>
              <tbody>
                {paymentLogs
                  .filter((l) => !logDateFilter || new Date(l.created_at).toLocaleDateString('en-CA') === logDateFilter)
                  .map((l) => (
                  <tr key={l.log_id}>
                    <td>{l.log_id}</td>
                    <td>{l.order_id}</td>
                    <td>{l.payment_reference}</td>
                    <td>{l.event_type}</td>
                    <td><span className={`badge ${l.status === 'Completed' ? 'b-ok' : l.status === 'Cancelled' ? 'b-bad' : 'b-warn'}`}>{l.status}</span></td>
                    <td>{new Date(l.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'account' && <AccountSettingsCard user={user} onSaved={() => notify('Profile updated')} />}

      {adjustTarget && (
        <div className="overlay open" role="dialog" aria-modal="true">
          <form className="modal sm" onSubmit={adjustStock}>
            <div className="modal-head">
              <h3>Adjust {adjustTarget.product_id}</h3>
              <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setAdjustTarget(null)}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field full">
                  <label>Quantity change</label>
                  <input className="input" type="number" required value={delta} onChange={(e) => setDelta(e.target.value)} />
                </div>
                <div className="field full">
                  <label>Notes</label>
                  <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
                </div>
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-secondary" onClick={() => setAdjustTarget(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save adjustment</button>
            </div>
          </form>
        </div>
      )}

      {viewOrderTarget && (() => {
        const cust = customers.find((c) => c.customer_id === viewOrderTarget.customer_id);
        const addr = viewOrderTarget.shipping_address;
        const recipientName = addr?.full_name || cust?.full_name || viewOrderTarget.customer_id;
        const recipientPhone = addr?.contact_no || cust?.contact_no || null;
        const recipientEmail = cust?.email || null;
        const nextAction: { label: string; next: FulfillmentStatus; cls: string } | null =
          viewOrderTarget.status === 'Cancelled'
            ? null
            : viewOrderTarget.fulfillment_status === 'Placed'
            ? { label: 'Confirm order', next: 'Confirmed', cls: 'btn-primary' }
            : viewOrderTarget.fulfillment_status === 'Confirmed'
            ? { label: 'Mark as packed', next: 'Packed', cls: 'btn-primary' }
            : viewOrderTarget.fulfillment_status === 'Packed'
            ? { label: 'Fulfill / Deliver', next: 'Delivered', cls: 'btn-success' }
            : null;
        return (
          <>
            <div className="inspector-backdrop" onClick={() => setViewOrderTarget(null)} aria-hidden="true" />
            <aside className="inspector-drawer" role="dialog" aria-modal="true" aria-label={`Order ${viewOrderTarget.order_id}`}>
              <div className="modal-head">
                <div>
                  <h3>Order {viewOrderTarget.order_id}</h3>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                    {new Date(viewOrderTarget.created_at).toLocaleString()}
                  </div>
                </div>
                <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setViewOrderTarget(null)}>✕</button>
              </div>
              <div className="modal-body" style={{ display: 'grid', gap: 14, alignContent: 'start' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                  <span>
                    Payment: <b>{viewOrderTarget.payment_method}</b>
                    {viewOrderTarget.ewallet_provider ? ` (${viewOrderTarget.ewallet_provider})` : ''}
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <span className={`badge ${viewOrderTarget.status === 'Completed' ? 'b-ok' : viewOrderTarget.status === 'Cancelled' ? 'b-bad' : 'b-warn'}`}>
                      {viewOrderTarget.status}
                    </span>
                    <span className="badge b-info">{viewOrderTarget.fulfillment_status}</span>
                  </div>
                </div>

                <div style={{ padding: 12, borderRadius: 10, background: 'var(--panel-2)', border: '1px solid var(--line)', fontSize: 13, display: 'grid', gap: 4 }}>
                  <div style={{ fontWeight: 700, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)', marginBottom: 2 }}>
                    Customer &amp; Delivery Details
                  </div>
                  <div style={{ fontWeight: 700 }}>{recipientName}</div>
                  {recipientPhone && <div>Contact: {recipientPhone}</div>}
                  {recipientEmail && <div style={{ color: 'var(--muted)' }}>{recipientEmail}</div>}
                  {addr ? (
                    <div style={{ marginTop: 4, color: 'var(--text)' }}>
                      {addr.street_address}
                      {addr.barangay ? `, Brgy. ${addr.barangay}` : ''}
                      {addr.city ? `, ${addr.city}` : ''}
                      {addr.province ? `, ${addr.province}` : ''}
                      {addr.postal_code ? ` ${addr.postal_code}` : ''}
                    </div>
                  ) : (
                    <div style={{ marginTop: 4, color: 'var(--muted)', fontSize: 12 }}>No shipping address recorded on this order.</div>
                  )}
                </div>

                <div>
                  <div style={{ fontWeight: 700, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)', marginBottom: 8 }}>
                    Purchased Items ({(viewOrderTarget.items || []).reduce((s, it) => s + it.quantity, 0)})
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr><th>Product</th><th>Size / Color</th><th>Qty</th><th>Total</th></tr>
                      </thead>
                      <tbody>
                        {(viewOrderTarget.items || []).map((it) => (
                          <tr key={it.order_item_id}>
                            <td style={{ fontWeight: 600 }}>{it.product_name}</td>
                            <td>{it.size || '—'}</td>
                            <td>{it.quantity}</td>
                            <td>{formatCurrency(it.line_total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div style={{ display: 'grid', gap: 6, paddingTop: 10, borderTop: '1px solid var(--line)', fontSize: 13 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)' }}>
                    <span>Subtotal</span>
                    <span>{formatCurrency(viewOrderTarget.subtotal)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)' }}>
                    <span>Shipping</span>
                    <span>{viewOrderTarget.shipping_fee === 0 ? 'Free' : formatCurrency(viewOrderTarget.shipping_fee)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 15, paddingTop: 4 }}>
                    <span>Total</span>
                    <span>{formatCurrency(viewOrderTarget.total_amount)}</span>
                  </div>
                </div>
              </div>
              <div className="modal-foot">
                <button type="button" className="btn btn-secondary" onClick={() => setViewOrderTarget(null)}>Close</button>
                {nextAction && (
                  <button
                    type="button"
                    className={`btn ${nextAction.cls}`}
                    onClick={async () => {
                      await updateFulfillment(viewOrderTarget.order_id, nextAction.next);
                      setViewOrderTarget(null);
                    }}
                  >
                    {nextAction.label}
                  </button>
                )}
              </div>
            </aside>
          </>
        );
      })()}

      {toast && <div className="toast">{toast}</div>}
    </PortalShell>
  );
}
