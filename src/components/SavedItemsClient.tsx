'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { AppUser, Product } from '@/lib/types';
import { formatPrice } from '@/lib/format';
import { CustomerShell, type HydratedCartItem } from './CustomerShell';

export function SavedItemsClient({
  user,
  allProducts,
  initialSavedIds,
}: {
  user: AppUser;
  allProducts: Product[];
  initialSavedIds: string[];
}) {
  const [savedIds, setSavedIds] = useState<string[]>(initialSavedIds);
  const [cartItems, setCartItems] = useState<HydratedCartItem[]>([]);
  const [toastMsg, setToastMsg] = useState('');

  const refreshCart = useCallback(async () => {
    const res = await fetch('/api/cart');
    if (res.ok) {
      const c = await res.json();
      setCartItems(c.items || []);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/cart').then(async (res) => {
      if (res.ok && !cancelled) {
        const c = await res.json();
        setCartItems(c.items || []);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const savedProducts = allProducts.filter((p) => savedIds.includes(p.product_id));

  async function moveToBag(p: Product) {
    const res = await fetch('/api/cart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: p.product_id, size: p.sizes[0] || 'M', quantity: 1 }),
    });
    if (res.ok) {
      setToastMsg(`Added ${p.name} to bag`);
      setTimeout(() => setToastMsg(''), 2200);
      await refreshCart();
    }
  }

  async function removeSaved(productId: string) {
    const res = await fetch('/api/wishlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: productId }),
    });
    if (res.ok) {
      setSavedIds((prev) => prev.filter((id) => id !== productId));
      setToastMsg('Removed from saved items');
      setTimeout(() => setToastMsg(''), 2200);
    }
  }

  return (
    <CustomerShell user={user} cartItems={cartItems} onRefreshCart={refreshCart}>
      <section className="block" style={{ paddingTop: 36 }}>
        <div className="wrap" style={{ maxWidth: 1020 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 18, flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div className="eyebrow">Account hub</div>
              <h1 style={{ fontSize: 38 }}>Saved items ({savedProducts.length})</h1>
            </div>
            <Link href="/" className="btn btn-outline btn-sm">
              ← Back to storefront
            </Link>
          </div>

          <nav className="mini-nav" aria-label="Account sections">
            <Link href="/account">Profile &amp; security</Link>
            <Link href="/orders">My orders</Link>
            <Link href="/saved" className="on">Saved items ({savedProducts.length})</Link>
          </nav>

          {savedProducts.length === 0 ? (
            <div className="panel">
              <p className="sm" style={{ marginBottom: 16 }}>
                You haven’t saved any pieces yet. Tap the heart icon on any item to save it for later.
              </p>
              <Link href="/" className="btn">Explore new arrivals</Link>
            </div>
          ) : (
            <div className="prod-grid">
              {savedProducts.map((p, idx) => {
                const toneClass = ['', 'b', 'c', 'd'][idx % 4];
                return (
                  <div key={p.product_id} className="card">
                    <Link href={`/products/${p.product_id}`} style={{ textDecoration: 'none' }}>
                      {p.image_url ? (
                        <div className="ph" style={{ padding: 0, overflow: 'hidden', position: 'relative', aspectRatio: '4 / 5' }}>
                          <Image
                            src={p.image_url}
                            alt={p.name}
                            fill
                            sizes="(max-width: 640px) 50vw, 25vw"
                            unoptimized={p.image_url.startsWith('data:')}
                            style={{ objectFit: 'cover' }}
                          />
                        </div>
                      ) : (
                        <div className={`ph ${toneClass}`} data-label={p.category} />
                      )}
                    </Link>
                    <button
                      className="heart on"
                      aria-label="Remove from saved"
                      onClick={() => removeSaved(p.product_id)}
                    >
                      <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
                        <path d="M12 20s-8-4.8-8-11a4.5 4.5 0 018-2.7A4.5 4.5 0 0120 9c0 6.2-8 11-8 11z" />
                      </svg>
                    </button>
                    <Link href={`/products/${p.product_id}`} style={{ textDecoration: 'none' }}>
                      <h4>{p.name}</h4>
                    </Link>
                    <div className="price" style={{ marginBottom: 10 }}>{formatPrice(p.price)}</div>
                    <button className="btn btn-sm btn-block" onClick={() => moveToBag(p)}>
                      Add to bag
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
      {toastMsg && <div className="toast">{toastMsg}</div>}
    </CustomerShell>
  );
}
