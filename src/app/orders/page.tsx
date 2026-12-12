'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import type { AppUser, Order, Product } from '@/lib/types';
import { formatPrice } from '@/lib/format';
import { openPrintableReceipt } from '@/lib/receipt';
import { CustomerShell } from '@/components/CustomerShell';
import { StarRating } from '@/components/StarRating';

type OrderViewTab = 'active' | 'toPay' | 'inTransit' | 'history';

function isHistoryOrder(order: Order): boolean {
  return (
    order.status === 'Cancelled' ||
    (order.status === 'Completed' && order.fulfillment_status === 'Delivered')
  );
}

function getBuyerStageLabel(order: Order): string {
  if (order.status === 'Cancelled') return 'Cancelled';
  if (order.status === 'Pending') {
    return order.payment_method === 'Cash' ? 'Confirmed · COD' : 'Awaiting Payment';
  }
  if (order.fulfillment_status === 'Delivered') return 'Delivered';
  if (order.fulfillment_status === 'Packed') return 'On the Way';
  return 'Paid · Preparing';
}

function getStageProgressText(order: Order): string {
  if (order.status === 'Cancelled') return 'Order cancelled';
  if (order.status === 'Pending') {
    return order.payment_method === 'Cash' ? 'Queued for preparation (COD)' : 'Payment required to process';
  }
  if (order.fulfillment_status === 'Delivered') return 'Delivered to your address';
  if (order.fulfillment_status === 'Packed') return 'Packed & on the way';
  if (order.fulfillment_status === 'Confirmed') return 'Confirmed & preparing';
  return 'Order placed · preparing';
}

export default function MyOrdersPage() {
  const router = useRouter();
  const [user, setUser] = useState<AppUser | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [productMap, setProductMap] = useState<Record<string, Product>>({});
  const [activeTab, setActiveTab] = useState<OrderViewTab>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    orderId: string;
    productId: string;
    productName: string;
  } | null>(null);
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const load = useCallback(async () => {
    const sRes = await fetch('/api/auth/session');
    const s = await sRes.json();
    if (!s.user) {
      router.push('/login');
      return;
    }
    setUser(s.user);
    const [oRes, pRes] = await Promise.all([fetch('/api/orders'), fetch('/api/products')]);
    if (oRes.ok) {
      const o = await oRes.json();
      setOrders(o.orders || []);
    }
    if (pRes.ok) {
      const p = await pRes.json();
      const map: Record<string, Product> = {};
      for (const prod of (p.products || []) as Product[]) {
        map[prod.product_id] = prod;
      }
      setProductMap(map);
    }
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const sRes = await fetch('/api/auth/session');
      const s = await sRes.json();
      if (cancelled) return;
      if (!s.user) {
        router.push('/login');
        return;
      }
      setUser(s.user);
      const [oRes, pRes] = await Promise.all([fetch('/api/orders'), fetch('/api/products')]);
      if (cancelled) return;
      if (oRes.ok) {
        const o = await oRes.json();
        setOrders(o.orders || []);
      }
      if (pRes.ok) {
        const p = await pRes.json();
        const map: Record<string, Product> = {};
        for (const prod of (p.products || []) as Product[]) {
          map[prod.product_id] = prod;
        }
        setProductMap(map);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  // Auto-refresh customer orders every 15s when visible and no modal is open
  useEffect(() => {
    const poll = () => {
      if (document.hidden || detailOrder || reviewTarget || cancelTarget) return;
      void load();
    };
    const interval = setInterval(poll, 15000);
    const onVisible = () => {
      if (!document.hidden && !detailOrder && !reviewTarget && !cancelTarget) {
        void load();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load, detailOrder, reviewTarget, cancelTarget]);

  async function handleReorder(ord: Order) {
    if (!ord.items || ord.items.length === 0 || reorderingId) return;
    setReorderingId(ord.order_id);
    try {
      let addedCount = 0;
      for (const item of ord.items) {
        const res = await fetch('/api/cart', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            product_id: item.product_id,
            size: item.size || 'M',
            quantity: item.quantity,
          }),
        });
        if (res.ok) addedCount += 1;
      }
      if (addedCount > 0) {
        router.push('/bag');
      } else {
        setToastMsg('These items are no longer available to reorder.');
        setTimeout(() => setToastMsg(''), 2500);
      }
    } finally {
      setReorderingId(null);
    }
  }

  async function confirmCancel() {
    if (!cancelTarget) return;
    const res = await fetch(`/api/orders/${cancelTarget.order_id}/cancel`, { method: 'POST' });
    if (res.ok) {
      setToastMsg(`Order ${cancelTarget.order_id} cancelled`);
      setCancelTarget(null);
      setTimeout(() => setToastMsg(''), 2200);
      await load();
    }
  }

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewTarget || !revComment.trim()) return;
    const res = await fetch('/api/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        product_id: reviewTarget.productId,
        order_id: reviewTarget.orderId,
        rating: revRating,
        comment: revComment.trim(),
      }),
    });
    if (res.ok) {
      const prodId = reviewTarget.productId;
      setReviewTarget(null);
      setRevComment('');
      router.push(`/products/${prodId}#reviews`);
    }
  }

  const activeOrders = orders.filter((o) => !isHistoryOrder(o));
  const toPayOrders = activeOrders.filter((o) => o.status === 'Pending');
  const inTransitOrders = activeOrders.filter((o) => o.status === 'Completed');
  const historyOrders = orders.filter((o) => isHistoryOrder(o));

  const tabOrders =
    activeTab === 'active'
      ? activeOrders
      : activeTab === 'toPay'
      ? toPayOrders
      : activeTab === 'inTransit'
      ? inTransitOrders
      : historyOrders;

  const q = searchQuery.trim().toLowerCase();
  const filteredOrders = tabOrders.filter((o) => {
    if (!q) return true;
    const idMatch = o.order_id.toLowerCase().includes(q);
    const itemMatch = (o.items || []).some((it) => it.product_name.toLowerCase().includes(q));
    return idMatch || itemMatch;
  });

  function renderThumbnail(productId: string, productName: string) {
    const prod = productMap[productId];
    if (prod?.image_url) {
      return (
        <div className="ph" style={{ padding: 0, overflow: 'hidden', position: 'relative', width: '100%', height: '100%' }}>
          <Image
            src={prod.image_url}
            alt={productName}
            fill
            sizes="56px"
            unoptimized={prod.image_url.startsWith('data:')}
            style={{ objectFit: 'cover' }}
          />
        </div>
      );
    }
    return <div className="ph b" data-label="" />;
  }

  return (
    <CustomerShell user={user}>
      <section className="block" style={{ paddingTop: 36 }}>
        <div className="wrap" style={{ maxWidth: 1060 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 18, flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div className="eyebrow">Account hub</div>
              <h1 style={{ fontSize: 38 }}>My orders</h1>
            </div>
            <Link href="/" className="btn btn-outline btn-sm">
              ← Back to storefront
            </Link>
          </div>

          <nav className="mini-nav" aria-label="Account sections">
            <Link href="/account">Profile &amp; security</Link>
            <Link href="/orders" className="on">My orders ({orders.length})</Link>
            <Link href="/saved">Saved items</Link>
          </nav>

          {/* Single Unified Tab Bar + Search */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 14,
              borderBottom: '1px solid var(--line)',
              paddingBottom: 12,
              marginBottom: 22,
            }}
          >
            <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }} role="tablist" aria-label="Filter orders">
              {[
                { key: 'active', label: `Active (${activeOrders.length})` },
                { key: 'toPay', label: `To Pay (${toPayOrders.length})` },
                { key: 'inTransit', label: `In Transit (${inTransitOrders.length})` },
                { key: 'history', label: `History (${historyOrders.length})` },
              ].map((t) => {
                const isOn = activeTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={isOn}
                    onClick={() => setActiveTab(t.key as OrderViewTab)}
                    style={{
                      background: 'none',
                      border: 0,
                      borderBottom: isOn ? '2px solid var(--ink)' : '2px solid transparent',
                      padding: '4px 0 8px',
                      marginBottom: -13,
                      fontSize: 12,
                      letterSpacing: '0.1em',
                      textTransform: 'uppercase',
                      fontWeight: isOn ? 600 : 400,
                      color: isOn ? 'var(--ink)' : 'var(--muted)',
                      cursor: 'pointer',
                    }}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
            <input
              type="search"
              className="input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order # or item..."
              aria-label="Search orders by order ID or item name"
              style={{ height: 34, width: 220, fontSize: 13 }}
            />
          </div>

          {filteredOrders.length === 0 ? (
            <div className="panel" style={{ display: 'grid', gap: 10, justifyItems: 'start' }}>
              <p className="sm">
                {activeTab === 'history'
                  ? 'No past delivered or cancelled orders yet.'
                  : 'No orders in this stage right now.'}
              </p>
              {(activeTab !== 'active' || q) && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setActiveTab('active');
                    setSearchQuery('');
                  }}
                >
                  View all active
                </button>
              )}
            </div>
          ) : (
            <div className="order-list" style={{ gap: 16 }}>
              {filteredOrders.map((ord) => {
                const pillClass =
                  ord.status === 'Completed'
                    ? 'p-done'
                    : ord.status === 'Cancelled'
                    ? 'p-cancel'
                    : 'p-pending';
                const isDelivered = ord.status === 'Completed' && ord.fulfillment_status === 'Delivered';
                const totalQty = (ord.items || []).reduce((acc, it) => acc + it.quantity, 0);

                return (
                  <div key={ord.order_id} className="order-card" style={{ padding: '18px 22px', gap: 14 }}>
                    {/* Zone 1: Clean Header */}
                    <div className="order-card-head" style={{ paddingBottom: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <b style={{ fontWeight: 600, fontSize: 14 }}>{ord.order_id}</b>
                        <span className={`pill ${pillClass}`} style={{ fontSize: 10, padding: '2px 8px' }}>
                          {getBuyerStageLabel(ord)}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
                        <span className="sm" style={{ fontSize: 12 }}>
                          {new Date(ord.created_at).toLocaleDateString()} · {totalQty} {totalQty === 1 ? 'item' : 'items'}
                        </span>
                        <span style={{ fontFamily: 'var(--serif)', fontSize: 21, fontWeight: 500 }}>
                          {formatPrice(ord.total_amount)}
                        </span>
                      </div>
                    </div>

                    {/* Zone 2: Flat Hairline Item Rows (No Nested Boxes) */}
                    <div>
                      {(ord.items || []).map((item, idx) => (
                        <div
                          key={item.order_item_id}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '48px 1fr auto',
                            gap: 14,
                            alignItems: 'center',
                            padding: '10px 0',
                            borderTop: idx > 0 ? '1px solid var(--line)' : 'none',
                          }}
                        >
                          <div style={{ width: 48, height: 60, overflow: 'hidden' }}>
                            {renderThumbnail(item.product_id, item.product_name)}
                          </div>
                          <div>
                            <Link href={`/products/${item.product_id}`} style={{ textDecoration: 'none', fontWeight: 500, fontSize: 14 }}>
                              {item.product_name}
                            </Link>
                            <div className="sm" style={{ fontSize: 12, marginTop: 2 }}>
                              {item.size ? `${item.size} · ` : ''}Qty {item.quantity} × {formatPrice(item.unit_price)}
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 500, fontSize: 14 }}>{formatPrice(item.line_total)}</span>
                            {isDelivered && (
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                style={{ height: 26, padding: '0 10px', fontSize: 10 }}
                                onClick={() => {
                                  setReviewTarget({
                                    orderId: ord.order_id,
                                    productId: item.product_id,
                                    productName: item.product_name,
                                  });
                                  setRevRating(5);
                                  setRevComment('');
                                }}
                              >
                                Review
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Zone 3: Slim Progress & Primary Action Footer */}
                    <div className="order-card-foot" style={{ paddingTop: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                        <span className="sm" style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <span
                            style={{
                              width: 7,
                              height: 7,
                              borderRadius: '50%',
                              background:
                                ord.status === 'Cancelled'
                                  ? 'var(--bad)'
                                  : ord.status === 'Pending'
                                  ? 'var(--warn)'
                                  : 'var(--ok)',
                            }}
                          />
                          {getStageProgressText(ord)}
                        </span>
                        <button type="button" className="btn btn-link" style={{ fontSize: 11 }} onClick={() => setDetailOrder(ord)}>
                          Track &amp; Details →
                        </button>
                      </div>
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                        {isHistoryOrder(ord) && (ord.items || []).length > 0 && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={reorderingId === ord.order_id}
                            onClick={() => handleReorder(ord)}
                          >
                            {reorderingId === ord.order_id ? 'Adding...' : 'Reorder'}
                          </button>
                        )}
                        {ord.status === 'Pending' && (
                          <button
                            type="button"
                            className="btn btn-link"
                            style={{ fontSize: 11, color: 'var(--bad)' }}
                            onClick={() => setCancelTarget(ord)}
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {detailOrder && (
        <div className="overlay open" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) setDetailOrder(null); }}>
          <div className="modal compact">
            <div className="m-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: 22 }}>Order {detailOrder.order_id}</h3>
                <span className={`pill ${detailOrder.status === 'Completed' ? 'p-done' : detailOrder.status === 'Cancelled' ? 'p-cancel' : 'p-pending'}`}>
                  {getBuyerStageLabel(detailOrder)}
                </span>
              </div>
              <button type="button" className="x" onClick={() => setDetailOrder(null)} aria-label="Close">✕</button>
            </div>
            <div className="m-body" style={{ display: 'grid', gap: 12 }}>
              <div className="sm" style={{ fontSize: 12 }}>
                {new Date(detailOrder.created_at).toLocaleDateString()} · {detailOrder.channel} · {detailOrder.payment_method}
                {detailOrder.ewallet_provider ? ` (${detailOrder.ewallet_provider})` : ''}
              </div>

              {detailOrder.status !== 'Cancelled' && (
                <div className="stepper" style={{ width: '100%', fontSize: 10 }}>
                  {['Placed', 'Confirmed', 'Packed', 'Delivered'].map((st, idx) => {
                    const active = ['Placed', 'Confirmed', 'Packed', 'Delivered'].indexOf(
                      detailOrder.fulfillment_status || 'Placed'
                    );
                    return (
                      <div key={st} className={idx <= active ? 'on' : ''}>{st}</div>
                    );
                  })}
                </div>
              )}

              {detailOrder.shipping_address && (
                <div style={{ padding: '10px 12px', background: 'var(--cream)', border: '1px solid var(--line)', fontSize: 12 }}>
                  <b>{detailOrder.shipping_address.full_name}</b> · {detailOrder.shipping_address.contact_no}
                  <div className="sm" style={{ fontSize: 12, marginTop: 2 }}>
                    {detailOrder.shipping_address.street_address}, {detailOrder.shipping_address.barangay}, {detailOrder.shipping_address.city}, {detailOrder.shipping_address.province}
                  </div>
                </div>
              )}

              <div style={{ display: 'grid', gap: 6 }}>
                <div className="eyebrow" style={{ marginBottom: 2 }}>Items ({(detailOrder.items || []).length})</div>
                {(detailOrder.items || []).map((item) => {
                  const canRev = detailOrder.status === 'Completed' && detailOrder.fulfillment_status === 'Delivered';
                  return (
                    <div key={item.order_item_id} className="order-item-box" style={{ padding: '8px 10px', gap: 10 }}>
                      {renderThumbnail(item.product_id, item.product_name)}
                      <div>
                        <Link href={`/products/${item.product_id}`} style={{ textDecoration: 'none', fontWeight: 500, fontSize: 13 }}>
                          {item.product_name}
                        </Link>
                        <div className="sm" style={{ fontSize: 12 }}>
                          {item.size ? `${item.size} · ` : ''}Qty {item.quantity} × {formatPrice(item.unit_price)}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', display: 'grid', gap: 4, justifyItems: 'end' }}>
                        <span style={{ fontWeight: 500, fontSize: 13 }}>{formatPrice(item.line_total)}</span>
                        {canRev && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            style={{ height: 24, padding: '0 8px', fontSize: 10 }}
                            onClick={() => {
                              setDetailOrder(null);
                              setReviewTarget({
                                orderId: detailOrder.order_id,
                                productId: item.product_id,
                                productName: item.product_name,
                              });
                              setRevRating(5);
                              setRevComment('');
                            }}
                          >
                            Review
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{ borderTop: '1px solid var(--line)', paddingTop: 10, display: 'grid', gap: 4, fontSize: 13 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="sm">Subtotal · Shipping</span>
                  <span>{formatPrice(detailOrder.subtotal)} · {detailOrder.shipping_fee === 0 ? 'Free' : formatPrice(detailOrder.shipping_fee)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, fontSize: 15, paddingTop: 4 }}>
                  <span>Total</span>
                  <span>{formatPrice(detailOrder.total_amount)}</span>
                </div>
              </div>
            </div>
            <div className="m-foot" style={{ justifyContent: 'space-between' }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => openPrintableReceipt(detailOrder)}>
                Download / Print Receipt
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setDetailOrder(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {cancelTarget && (
        <div className="overlay open" role="alertdialog" aria-modal="true">
          <div className="modal xs">
            <div className="m-body">
              <h3 style={{ fontSize: 28, marginBottom: 8 }}>Cancel this order?</h3>
              <p className="sm" style={{ color: 'var(--ink)' }}>
                Cancel order {cancelTarget.order_id}? Reserved items will return to stock.
              </p>
            </div>
            <div className="m-foot">
              <button className="btn btn-outline" onClick={() => setCancelTarget(null)}>
                Keep order
              </button>
              <button className="btn btn-danger" onClick={confirmCancel}>
                Cancel order
              </button>
            </div>
          </div>
        </div>
      )}

      {reviewTarget && (
        <div className="overlay open" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) setReviewTarget(null); }}>
          <form className="modal compact" onSubmit={submitReview}>
            <div className="m-head">
              <h3>Review {reviewTarget.productName}</h3>
              <button type="button" className="x" onClick={() => setReviewTarget(null)} aria-label="Close">✕</button>
            </div>
            <div className="m-body" style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'var(--cream)', border: '1px solid var(--line)', fontSize: 13 }}>
                <span>Verified order <b>{reviewTarget.orderId}</b></span>
                <Link href={`/products/${reviewTarget.productId}#reviews`} style={{ textDecoration: 'none', fontWeight: 500 }}>
                  View product →
                </Link>
              </div>
              <div className="field">
                <label>Rating</label>
                <StarRating value={revRating} onChange={setRevRating} />
              </div>
              <div className="field">
                <label>Your review <span className="req">*</span></label>
                <textarea
                  className="input"
                  required
                  placeholder="Share how this piece fits and feels..."
                  value={revComment}
                  onChange={(e) => setRevComment(e.target.value)}
                />
              </div>
            </div>
            <div className="m-foot">
              <button type="button" className="btn btn-outline" onClick={() => setReviewTarget(null)}>Cancel</button>
              <button type="submit" className="btn">Post review</button>
            </div>
          </form>
        </div>
      )}

      {toastMsg && <div className="toast">{toastMsg}</div>}
    </CustomerShell>
  );
}
