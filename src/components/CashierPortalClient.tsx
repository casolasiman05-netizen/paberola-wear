'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import type {
  AppUser,
  EWalletProvider,
  InventoryItem,
  Order,
  PaymentMethod,
  Product,
} from '@/lib/types';
import { formatBranchName } from '@/lib/branches';
import { formatCurrency } from '@/lib/format';
import { AccountSettingsCard, PortalShell, type NavItem, type PortalNotification } from './PortalShell';
import { downloadCsv } from '@/lib/csv-export';

interface PosLine {
  product: Product;
  size: string;
  quantity: number;
}

export function CashierPortalClient({
  user,
  products,
  inventory,
  orders,
}: {
  user: AppUser;
  products: Product[];
  inventory: InventoryItem[];
  orders: Order[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState('pos');
  const [posSearch, setPosSearch] = useState('');
  const [posCatFilter, setPosCatFilter] = useState('All');
  const [posView, setPosView] = useState<'grid' | 'table'>('grid');
  const [skuInput, setSkuInput] = useState('');
  const [histStatusFilter, setHistStatusFilter] = useState('All');
  const [histYearFilter, setHistYearFilter] = useState('All');
  const [histDateFilter, setHistDateFilter] = useState('');
  const [cart, setCart] = useState<PosLine[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [ewalletProvider, setEwalletProvider] = useState<EWalletProvider>('GCash');
  const [amountReceived, setAmountReceived] = useState('');
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const navItems: NavItem[] = [
    { id: 'pos', label: 'POS Terminal', icon: 'pos' },
    { id: 'history', label: 'Order History', icon: 'orders' },
  ];

  const notifications: PortalNotification[] = orders
    .filter((o) => o.status === 'Pending')
    .map((o) => ({
      id: `pos-${o.order_id}`,
      title: `Pending order · ${o.order_id}`,
      detail: `${formatCurrency(o.total_amount)} (${o.payment_method})`,
      tone: 'warn' as const,
    }));

  const total = cart.reduce((s, l) => s + l.product.price * l.quantity, 0);
  const cashNum = Number(amountReceived || 0);
  const change = paymentMethod === 'Cash' ? Math.max(0, cashNum - total) : 0;

  function addToPosCart(product: Product) {
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.product.product_id === product.product_id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { product, size: product.sizes[0] || 'M', quantity: 1 }];
    });
  }

  function updateQty(productId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((x) =>
          x.product.product_id === productId
            ? { ...x, quantity: x.quantity + delta }
            : x
        )
        .filter((x) => x.quantity > 0)
    );
  }

  async function completeSale(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (cart.length === 0) return;
    if (paymentMethod === 'Cash' && cashNum < total) {
      setError('Amount received must cover the total.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/pos/sale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payment_method: paymentMethod,
          ewallet_provider: ewalletProvider,
          amount_received: paymentMethod === 'Cash' ? cashNum : undefined,
          items: cart.map((c) => ({
            product_id: c.product.product_id,
            size: c.size,
            quantity: c.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Sale failed');
        return;
      }
      setCart([]);
      setAmountReceived('');
      setReceiptOrder(data.order);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <PortalShell
      user={user}
      portalTitle={`Cashier · ${formatBranchName(user.branch_id)}`}
      navItems={navItems}
      activeTab={tab}
      onTabChange={setTab}
      notifications={notifications}
    >
      {tab === 'pos' && (
        <>
          <div className="page-head">
            <h1>POS Terminal · {formatBranchName(user.branch_id)}</h1>
            <p>In-store Cash and E-wallet (GCash, Maya, QR Ph) sales complete immediately and sync to Supabase.</p>
          </div>

          <section className="grid-2" style={{ gridTemplateColumns: '1.3fr 1fr', alignItems: 'start' }}>
            <div className="card">
              <div className="btn-row" style={{ justifyContent: 'space-between' }}>
                <h3>Catalog ({formatBranchName(user.branch_id)})</h3>
                <div className="btn-row">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const match = products.find(
                        (p) => p.product_id.toLowerCase() === skuInput.trim().toLowerCase()
                      );
                      if (match) {
                        addToPosCart(match);
                        setSkuInput('');
                        setError('');
                      } else {
                        setError(`Product ID "${skuInput}" not found.`);
                      }
                    }}
                  >
                    <input
                      className="input"
                      style={{ width: 155, height: 34 }}
                      placeholder="SKU quick-add (Enter)"
                      value={skuInput}
                      onChange={(e) => setSkuInput(e.target.value)}
                    />
                  </form>
                  <input
                    className="input"
                    style={{ width: 135, height: 34 }}
                    placeholder="Search item..."
                    value={posSearch}
                    onChange={(e) => setPosSearch(e.target.value)}
                  />
                  <select
                    className="input"
                    style={{ width: 125, height: 34 }}
                    value={posCatFilter}
                    onChange={(e) => setPosCatFilter(e.target.value)}
                  >
                    <option value="All">All categories</option>
                    <option>Tops</option><option>Bottoms</option><option>Dresses</option><option>Blazers</option><option>Bags</option><option>Accessories</option><option>Shoes</option>
                  </select>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setPosView((v) => (v === 'grid' ? 'table' : 'grid'))}
                  >
                    {posView === 'grid' ? 'Table view' : 'Tile view'}
                  </button>
                </div>
              </div>

              {posView === 'grid' ? (
                <div className="pos-grid">
                  {products
                    .filter((p) => {
                      const matchCat = posCatFilter === 'All' || p.category === posCatFilter;
                      const matchQ = !posSearch.trim() || p.name.toLowerCase().includes(posSearch.toLowerCase()) || p.product_id.toLowerCase().includes(posSearch.toLowerCase());
                      return matchCat && matchQ;
                    })
                    .map((p) => {
                      const inv = inventory.find((i) => i.product_id === p.product_id);
                      return (
                        <button key={p.product_id} type="button" className="pos-tile" onClick={() => addToPosCart(p)}>
                          {p.image_url ? (
                            <img src={p.image_url} alt={p.name} style={{ width: '100%', height: 90, objectFit: 'cover', borderRadius: 6 }} />
                          ) : (
                            <div style={{ width: '100%', height: 90, borderRadius: 6, background: 'var(--panel)', border: '1px solid var(--line)', display: 'grid', placeItems: 'center', fontSize: 11, color: 'var(--muted)' }}>
                              {p.product_id}
                            </div>
                          )}
                          <div style={{ fontWeight: 700, fontSize: 13 }}>{p.name}</div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--muted)' }}>
                            <span>{formatCurrency(p.price)}</span>
                            <span>{inv?.quantity ?? 0} left</span>
                          </div>
                        </button>
                      );
                    })}
                </div>
              ) : (
                <div className="table-wrap" style={{ marginTop: 12 }}>
                  <table>
                    <thead>
                      <tr><th>ID</th><th>Product</th><th>Price</th><th>Stock</th><th></th></tr>
                    </thead>
                    <tbody>
                      {products
                        .filter((p) => {
                          const matchCat = posCatFilter === 'All' || p.category === posCatFilter;
                          const matchQ = !posSearch.trim() || p.name.toLowerCase().includes(posSearch.toLowerCase()) || p.product_id.toLowerCase().includes(posSearch.toLowerCase());
                          return matchCat && matchQ;
                        })
                        .map((p) => {
                        const inv = inventory.find((i) => i.product_id === p.product_id);
                        return (
                          <tr key={p.product_id}>
                            <td>{p.product_id}</td>
                            <td>{p.name}</td>
                            <td>{formatCurrency(p.price)}</td>
                            <td>{inv?.quantity ?? 0}</td>
                            <td>
                              <button className="btn btn-primary btn-sm" onClick={() => addToPosCart(p)}>
                                + Add
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <form className="card" onSubmit={completeSale}>
              <h3>Current sale</h3>
              <p className="sub mb">Walk-in Customer (CLO-CUS-0000)</p>

              {cart.length === 0 ? (
                <p className="sub mb">Select items from the catalog to start a sale.</p>
              ) : (
                <div className="table-wrap mb">
                  <table>
                    <tbody>
                      {cart.map((c) => (
                        <tr key={c.product.product_id}>
                          <td>{c.product.name}</td>
                          <td>
                            <div className="btn-row">
                              <button type="button" className="btn btn-secondary btn-sm" onClick={() => updateQty(c.product.product_id, -1)}>−</button>
                              <span>{c.quantity}</span>
                              <button type="button" className="btn btn-secondary btn-sm" onClick={() => updateQty(c.product.product_id, 1)}>+</button>
                            </div>
                          </td>
                          <td>{formatCurrency(c.product.price * c.quantity)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="stat" style={{ marginBottom: 14 }}>
                <div className="sub">Total due</div>
                <div className="val">{formatCurrency(total)}</div>
              </div>

              {error && <p style={{ color: 'var(--bad)', marginBottom: 10 }}>{error}</p>}

              <div className="form-grid">
                <div className="field full">
                  <label>Payment method <span className="req">*</span></label>
                  <select className="input" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}>
                    <option value="Cash">Cash</option>
                    <option value="E-wallet">E-wallet</option>
                  </select>
                </div>

                {paymentMethod === 'Cash' ? (
                  <>
                    <div className="field">
                      <label>Amount received</label>
                      <div className="prefix"><span>₱</span><input className="input" type="number" step="0.01" required value={amountReceived} onChange={(e) => setAmountReceived(e.target.value)} /></div>
                    </div>
                    <div className="field">
                      <label>Change</label>
                      <div className="prefix"><span>₱</span><input className="input" value={change.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} readOnly /></div>
                    </div>
                  </>
                ) : (
                  <div className="field full" style={{ display: 'grid', gap: 10 }}>
                    <label>E-wallet provider</label>
                    <select className="input" value={ewalletProvider} onChange={(e) => setEwalletProvider(e.target.value as EWalletProvider)}>
                      <option value="GCash">GCash</option>
                      <option value="Maya">Maya</option>
                      <option value="QR Ph">QR Ph</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="btn-row" style={{ marginTop: 16 }}>
                <button className="btn btn-primary btn-lg" type="submit" disabled={busy || cart.length === 0}>
                  {paymentMethod === 'Cash' ? 'Pay with Cash' : `Pay with ${ewalletProvider}`}
                </button>
              </div>
            </form>
          </section>
        </>
      )}

      {tab === 'history' && (
        <section className="card">
          <div style={{ display: 'grid', gap: 10, marginBottom: 14 }}>
            <div className="btn-row" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3>Branch order history · {formatBranchName(user.branch_id)}</h3>
                <p className="sub">Read-only branch orders (no cancel or refund)</p>
              </div>
              <div className="btn-row" style={{ gap: 8 }}>
                <input
                  type="date"
                  className="input"
                  style={{ width: 150, height: 34 }}
                  value={histDateFilter}
                  onChange={(e) => setHistDateFilter(e.target.value)}
                  aria-label="Filter order history by date"
                />
                {histDateFilter && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setHistDateFilter('')}>
                    ✕
                  </button>
                )}
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    downloadCsv(
                      `celeste-pos-history-${user.branch_id}.csv`,
                      ['Order ID', 'Channel', 'Payment', 'Total (PHP)', 'Status', 'Date'],
                      orders.map((o) => [o.order_id, o.channel, o.payment_method, o.total_amount.toFixed(2), o.status, o.created_at])
                    )
                  }
                >
                  Download CSV
                </button>
              </div>
            </div>
            <div className="btn-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <div className="seg" role="group" aria-label="Filter order year">
                {['All', ...Array.from(new Set(orders.map((o) => String(new Date(o.created_at).getFullYear())))).sort((a, b) => Number(b) - Number(a))].map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    className={histYearFilter === yr ? 'on' : ''}
                    onClick={() => setHistYearFilter(yr)}
                  >
                    {yr === 'All' ? 'All years' : yr}
                  </button>
                ))}
              </div>
              <div className="seg" role="group" aria-label="Filter order status">
                {['All', 'Pending', 'Completed', 'Cancelled'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={histStatusFilter === st ? 'on' : ''}
                    onClick={() => setHistStatusFilter(st)}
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
                <tr><th>Order ID</th><th>Channel</th><th>Payment</th><th>Date</th><th>Total</th><th>Status</th></tr>
              </thead>
              <tbody>
                {orders
                  .filter((o) => {
                    const matchStatus = histStatusFilter === 'All' || o.status === histStatusFilter;
                    const matchYear = histYearFilter === 'All' || String(new Date(o.created_at).getFullYear()) === histYearFilter;
                    const matchDate = !histDateFilter || new Date(o.created_at).toLocaleDateString('en-CA') === histDateFilter;
                    return matchStatus && matchYear && matchDate;
                  })
                  .map((o) => (
                  <tr key={o.order_id}>
                    <td>{o.order_id}</td>
                    <td>{o.channel}</td>
                    <td>{o.payment_method}{o.ewallet_provider ? ` (${o.ewallet_provider})` : ''}</td>
                    <td>{new Date(o.created_at).toLocaleString()}</td>
                    <td>{formatCurrency(o.total_amount)}</td>
                    <td><span className={`badge ${o.status === 'Completed' ? 'b-ok' : o.status === 'Cancelled' ? 'b-bad' : 'b-warn'}`}>{o.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'account' && <AccountSettingsCard user={user} onSaved={() => router.refresh()} />}

      {receiptOrder && (
        <div className="overlay open" role="dialog" aria-modal="true">
          <div className="modal sm">
            <div className="modal-head">
              <h3>Celeste Receipt</h3>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setReceiptOrder(null)}>✕</button>
            </div>
            <div className="modal-body">
              <p><b>Order:</b> {receiptOrder.order_id}</p>
              <p><b>Branch:</b> {formatBranchName(receiptOrder.branch_id)}</p>
              <p><b>Status:</b> {receiptOrder.status}</p>
              <p><b>Payment:</b> {receiptOrder.payment_method}{receiptOrder.ewallet_provider ? ` (${receiptOrder.ewallet_provider})` : ''}</p>
              {receiptOrder.paymongo_checkout_id && (
                <p><b>Reference:</b> {receiptOrder.paymongo_checkout_id}</p>
              )}
              <p><b>Total:</b> {formatCurrency(receiptOrder.total_amount)}</p>
              {receiptOrder.payment_method === 'Cash' && (
                <>
                  <p><b>Received:</b> {formatCurrency(receiptOrder.amount_received || 0)}</p>
                  <p><b>Change:</b> {formatCurrency(receiptOrder.change_amount || 0)}</p>
                </>
              )}
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-secondary" onClick={() => window.print()}>Print receipt</button>
              <button className="btn btn-primary" onClick={() => setReceiptOrder(null)}>Done</button>
            </div>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
