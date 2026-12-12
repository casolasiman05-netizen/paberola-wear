'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import type { AppUser, Order, Product } from '@/lib/types';
import { formatPrice } from '@/lib/format';
import { openPrintableReceipt } from '@/lib/receipt';
import { CustomerShell } from '@/components/CustomerShell';

function ConfirmationInner() {
  const router = useRouter();
  const params = useSearchParams();
  const orderId = params.get('orderId') || '';

  const [user, setUser] = useState<AppUser | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [productMap, setProductMap] = useState<Record<string, Product>>({});
  const [loading, setLoading] = useState(true);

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
        const found = ((o.orders || []) as Order[]).find((x) => x.order_id === orderId) || (o.orders || [])[0] || null;
        setOrder(found);
      }
      if (pRes.ok) {
        const p = await pRes.json();
        const map: Record<string, Product> = {};
        for (const prod of (p.products || []) as Product[]) {
          map[prod.product_id] = prod;
        }
        setProductMap(map);
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [orderId, router]);

  return (
    <CustomerShell user={user}>
      <section className="block" style={{ paddingTop: 48, paddingBottom: 72 }}>
        <div className="wrap" style={{ maxWidth: 1040 }}>
          {loading ? (
            <div className="panel" style={{ textAlign: 'center', padding: 48 }}>
              <p className="sm">Loading order confirmation...</p>
            </div>
          ) : !order ? (
            <div className="panel" style={{ textAlign: 'center', padding: 48 }}>
              <h1 style={{ fontSize: 36, marginBottom: 14 }}>Order not found</h1>
              <Link href="/orders" className="btn">Go to Track Orders</Link>
            </div>
          ) : (
            <>
              {/* Centered Editorial Confirmation Header */}
              <div style={{ textAlign: 'center', marginBottom: 40 }}>
                <div
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: '50%',
                    background: 'var(--ink)',
                    color: 'var(--btn-text)',
                    display: 'grid',
                    placeItems: 'center',
                    margin: '0 auto 18px',
                    fontSize: 22,
                  }}
                >
                  ✓
                </div>
                <div className="eyebrow">Order confirmation · {order.order_id}</div>
                <h1 style={{ fontSize: 44, marginBottom: 10 }}>
                  Thank you, {user?.full_name.split(' ')[0]}
                </h1>
                <p className="sm" style={{ maxWidth: 460, margin: '0 auto 14px' }}>
                  {order.status === 'Completed'
                    ? 'Your payment has been confirmed and your pieces are being prepared.'
                    : order.payment_method === 'Cash'
                    ? order.shipping_address?.street_address?.startsWith('Store Pickup')
                      ? 'Your Cash on Pickup order is placed and queued for store preparation.'
                      : 'Your Cash on Delivery order is placed and queued for preparation.'
                    : `Your ${order.ewallet_provider || 'E-wallet'} order is placed and queued for store confirmation.`}
                </p>
                <span className={`pill ${order.status === 'Completed' ? 'p-done' : order.status === 'Cancelled' ? 'p-cancel' : 'p-pending'}`}>
                  {order.status === 'Completed'
                    ? 'Paid · Preparing'
                    : order.status === 'Cancelled'
                    ? 'Cancelled'
                    : order.payment_method === 'Cash'
                    ? order.shipping_address?.street_address?.startsWith('Store Pickup')
                      ? 'Placed · Store Pickup'
                      : 'Placed · COD'
                    : `Placed · ${order.ewallet_provider || 'E-wallet'}`}
                </span>
              </div>

              {/* 2-Column Editorial Layout matching Checkout */}
              <div className="g2" style={{ gridTemplateColumns: '1.35fr 1fr', alignItems: 'start', gap: 26 }}>
                <div style={{ display: 'grid', gap: 20 }}>
                  <div className="panel">
                    <div className="eyebrow">Purchased items ({(order.items || []).length})</div>
                    <h3 style={{ fontSize: 24, marginBottom: 16 }}>Order items</h3>
                    <div className="order-items-stack">
                      {(order.items || []).map((item) => {
                        const prod = productMap[item.product_id];
                        return (
                          <div key={item.order_item_id} className="order-item-box">
                            {prod?.image_url ? (
                              <div className="ph" style={{ padding: 0, overflow: 'hidden', position: 'relative' }}>
                                <Image
                                  src={prod.image_url}
                                  alt={item.product_name}
                                  fill
                                  sizes="56px"
                                  unoptimized={prod.image_url.startsWith('data:')}
                                  style={{ objectFit: 'cover' }}
                                />
                              </div>
                            ) : (
                              <div className="ph b" data-label="" />
                            )}
                            <div>
                              <Link href={`/products/${item.product_id}`} style={{ textDecoration: 'none', fontWeight: 500, fontSize: 14 }}>
                                {item.product_name}
                              </Link>
                              <div className="sm" style={{ marginTop: 2 }}>
                                {item.size ? `${item.size} · ` : ''}Qty {item.quantity} × {formatPrice(item.unit_price)}
                              </div>
                            </div>
                            <div style={{ fontWeight: 500, fontSize: 14 }}>{formatPrice(item.line_total)}</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {order.shipping_address && (
                    <div className="panel">
                      <div className="eyebrow">Delivery details</div>
                      <h3 style={{ fontSize: 24, marginBottom: 10 }}>Shipping address</h3>
                      <div style={{ fontWeight: 500, fontSize: 15 }}>
                        {order.shipping_address.full_name} · {order.shipping_address.contact_no}
                      </div>
                      <p className="sm" style={{ marginTop: 4 }}>
                        {order.shipping_address.street_address}, Brgy. {order.shipping_address.barangay},{' '}
                        {order.shipping_address.city}, {order.shipping_address.province}{' '}
                        {order.shipping_address.postal_code || ''}
                      </p>
                    </div>
                  )}
                </div>

                <div className="sum" style={{ padding: 30 }}>
                  <div className="eyebrow">Receipt</div>
                  <h3 style={{ fontSize: 26, marginBottom: 16 }}>Order summary</h3>
                  <div className="ln">
                    <span>Order ID</span>
                    <span>{order.order_id}</span>
                  </div>
                  <div className="ln">
                    <span>Date</span>
                    <span>{new Date(order.created_at).toLocaleDateString()}</span>
                  </div>
                  <div className="ln">
                    <span>Payment mode</span>
                    <span>
                      {order.payment_method === 'Cash'
                        ? order.shipping_address?.street_address?.startsWith('Store Pickup')
                          ? 'Cash on Pickup'
                          : 'Cash on Delivery (COD)'
                        : `E-wallet (${order.ewallet_provider || 'E-wallet'})`}
                    </span>
                  </div>
                  <div className="ln">
                    <span>Subtotal</span>
                    <span>{formatPrice(order.subtotal)}</span>
                  </div>
                  <div className="ln">
                    <span>Shipping</span>
                    <span>{order.shipping_fee === 0 ? 'Free' : formatPrice(order.shipping_fee)}</span>
                  </div>
                  <div className="ln tot">
                    <span>Total</span>
                    <span style={{ fontFamily: 'var(--serif)', fontSize: 24 }}>{formatPrice(order.total_amount)}</span>
                  </div>

                  <div style={{ display: 'grid', gap: 10, marginTop: 22 }}>
                    <Link href="/orders" className="btn btn-block">
                      Track my order →
                    </Link>
                    <button
                      type="button"
                      className="btn btn-outline btn-block"
                      onClick={() => openPrintableReceipt(order)}
                    >
                      Download / Print Receipt
                    </button>
                    <Link href="/" className="btn btn-link" style={{ justifySelf: 'center', marginTop: 4, fontSize: 11 }}>
                      Continue shopping
                    </Link>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </section>
    </CustomerShell>
  );
}

export default function OrderConfirmationPage() {
  return (
    <Suspense fallback={null}>
      <ConfirmationInner />
    </Suspense>
  );
}
