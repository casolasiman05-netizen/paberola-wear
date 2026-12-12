'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import type { AppUser, Product, ProductImage, ProductReview } from '@/lib/types';
import { getSwatchColor } from '@/lib/colors';
import { formatPrice } from '@/lib/format';
import { CustomerShell, type HydratedCartItem } from './CustomerShell';
import { StarRating } from './StarRating';

export function ProductDetailClient({
  user,
  product,
  availableStock = 10,
  eligibleOrderId = null,
  relatedProducts = [],
}: {
  user: AppUser | null;
  product: Product;
  availableStock?: number;
  eligibleOrderId?: string | null;
  relatedProducts?: Product[];
}) {
  const router = useRouter();
  const colors = product.colors && product.colors.length > 0 ? product.colors : ['Cream', 'Espresso'];
  const gallery: ProductImage[] =
    product.gallery && product.gallery.length > 0
      ? product.gallery
      : product.image_url
      ? [{ url: product.image_url, color: colors[0] }]
      : [];

  const [size, setSize] = useState(product.sizes[0] || 'M');
  const [selectedColor, setSelectedColor] = useState(colors[0] || 'Cream');
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const [brokenImg, setBrokenImg] = useState(false);
  const [cartItems, setCartItems] = useState<HydratedCartItem[]>([]);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [newRating, setNewRating] = useState(5);
  const [newComment, setNewComment] = useState('');
  const [reviewErr, setReviewErr] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const refresh = useCallback(async () => {
    if (!user) return;
    const cRes = await fetch('/api/cart');
    if (cRes.ok) {
      const c = await cRes.json();
      setCartItems(c.items || []);
    }
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/reviews?product_id=${encodeURIComponent(product.product_id)}`).then(async (r) => {
      if (r.ok && !cancelled) {
        const d = await r.json();
        setReviews(d.reviews || []);
      }
    });
    if (user) {
      fetch('/api/cart').then(async (cRes) => {
        if (!cancelled && cRes.ok) {
          const c = await cRes.json();
          setCartItems(c.items || []);
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [user, product.product_id]);

  function handleSelectColor(color: string) {
    setSelectedColor(color);
    setBrokenImg(false);
    const target = color.trim().toLowerCase();
    const matchIdx = gallery.findIndex((g) => g.color?.trim().toLowerCase() === target);
    if (matchIdx >= 0) {
      setActiveImageIdx(matchIdx);
      return;
    }
    const colorIdx = colors.indexOf(color);
    if (colorIdx >= 0 && gallery[colorIdx]) {
      setActiveImageIdx(colorIdx);
    }
  }

  async function addToBag() {
    if (!user) {
      router.push('/login');
      return;
    }
    const res = await fetch('/api/cart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        product_id: product.product_id,
        size: `${size} · ${selectedColor}`,
        quantity: qty,
      }),
    });
    if (res.ok) {
      setToastMsg(`Added ${product.name} (${selectedColor}, ${size}) to bag`);
      setTimeout(() => setToastMsg(''), 2200);
      await refresh();
    }
  }

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    setReviewErr('');
    if (!newComment.trim()) return;
    const res = await fetch('/api/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        product_id: product.product_id,
        order_id: eligibleOrderId,
        rating: newRating,
        comment: newComment.trim(),
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setReviewErr(d.error || 'Could not post review.');
      return;
    }
    setReviews((prev) => [d.review, ...prev]);
    setNewComment('');
    setReviewModalOpen(false);
    setToastMsg('Thank you for your review');
    setTimeout(() => setToastMsg(''), 2200);
  }

  const activeImage = gallery[activeImageIdx];
  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
      : '5.0';

  return (
    <CustomerShell user={user} cartItems={cartItems} onRefreshCart={refresh}>
      <section className="block" style={{ paddingTop: 32 }}>
        <div className="wrap">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 26, flexWrap: 'wrap', gap: 12 }}>
            <p className="sm">
              <Link href="/" style={{ textDecoration: 'none' }}>Home</Link>
              {' / '}
              <Link href={`/?category=${encodeURIComponent(product.category)}`} style={{ textDecoration: 'none' }}>
                {product.category}
              </Link>
              {' / '}
              <span>{product.name}</span>
            </p>
            <Link href="/" className="btn btn-outline btn-sm">
              ← Back to storefront
            </Link>
          </div>

          <div className="qv" style={{ gridTemplateColumns: '1.08fr 0.92fr', gap: 42, alignItems: 'start' }}>
            {/* Left Gallery Column */}
            <div style={{ display: 'grid', gap: 14 }}>
              {activeImage && !brokenImg ? (
                <div className="ph" style={{ aspectRatio: '4/5', padding: 0, overflow: 'hidden', border: '1px solid var(--line)', position: 'relative' }}>
                  <Image
                    src={activeImage.url}
                    alt={`${product.name} - ${activeImage.color || selectedColor}`}
                    fill
                    priority
                    sizes="(max-width: 980px) 100vw, 50vw"
                    unoptimized={activeImage.url.startsWith('data:')}
                    onError={() => setBrokenImg(true)}
                    style={{ objectFit: 'cover' }}
                  />
                </div>
              ) : (
                <div
                  className="ph b"
                  style={{
                    aspectRatio: '4/5',
                    border: '1px solid var(--line)',
                    background: activeImage?.hex
                      ? `linear-gradient(155deg, ${activeImage.hex}2e, ${activeImage.hex}66)`
                      : undefined,
                  }}
                  data-label={`${product.type || product.category} · ${selectedColor}`}
                />
              )}

              {gallery.length > 1 && (
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {gallery.map((img, idx) => (
                    <button
                      key={`${img.url.slice(0, 24)}-${idx}`}
                      type="button"
                      onClick={() => {
                        setActiveImageIdx(idx);
                        if (img.color) setSelectedColor(img.color);
                      }}
                      style={{
                        width: 72,
                        height: 88,
                        padding: 0,
                        border: activeImageIdx === idx ? '2px solid var(--ink)' : '1px solid var(--line)',
                        background: 'var(--surface)',
                        cursor: 'pointer',
                        position: 'relative',
                        overflow: 'hidden',
                      }}
                    >
                      <Image
                        src={img.url}
                        alt={img.color || `View ${idx + 1}`}
                        fill
                        sizes="72px"
                        unoptimized={img.url.startsWith('data:')}
                        style={{ objectFit: 'cover' }}
                      />
                      {img.color && (
                        <span style={{ position: 'absolute', left: 0, right: 0, bottom: 0, background: 'rgba(35,27,22,0.75)', color: '#fff', fontSize: 10, padding: '2px 4px' }}>
                          {img.color}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right Product Info Column */}
            <div className="panel" style={{ display: 'grid', gap: 20, padding: 32 }}>
              <div>
                <div className="eyebrow">
                  {product.category}{product.type ? ` · ${product.type}` : ''} · {product.product_id}
                </div>
                <h1 style={{ fontSize: 40, marginBottom: 12 }}>{product.name}</h1>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ fontFamily: 'var(--serif)', fontSize: 30 }}>
                    {formatPrice(product.price)}
                  </div>
                  {availableStock <= 0 ? (
                    <span className="pill p-cancel">Out of stock</span>
                  ) : availableStock <= product.reorder_level ? (
                    <span className="pill p-pending">Low stock · {availableStock} left</span>
                  ) : (
                    <span className="pill p-done">In stock · {availableStock} available</span>
                  )}
                </div>
              </div>

              <p className="sm" style={{ color: 'var(--ink)', paddingTop: 14, borderTop: '1px solid var(--line)' }}>
                {product.description || 'Elevated everyday piece from Celeste by PABEROLA.'}
              </p>

              <div style={{ paddingTop: 14, borderTop: '1px solid var(--line)' }}>
                <div className="eyebrow" style={{ marginBottom: 10 }}>
                  Color · {selectedColor}
                  {activeImage?.season ? ` · ${activeImage.season}` : ''}
                </div>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                  {colors.map((c, cIdx) => {
                    const isSelected = selectedColor === c;
                    const hex = gallery[cIdx]?.hex || getSwatchColor(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => handleSelectColor(c)}
                        title={c}
                        aria-label={`Color ${c}`}
                        aria-pressed={isSelected}
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: '50%',
                          padding: 0,
                          background: hex,
                          border: '1px solid rgba(35, 27, 22, 0.25)',
                          boxShadow: isSelected
                            ? '0 0 0 2px var(--surface), 0 0 0 4px var(--ink)'
                            : 'none',
                          cursor: 'pointer',
                          transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                          transform: isSelected ? 'scale(1.06)' : 'scale(1)',
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <div className="eyebrow" style={{ marginBottom: 0 }}>Size</div>
                  <button
                    type="button"
                    className="btn btn-link"
                    style={{ fontSize: 11 }}
                    onClick={() => setSizeGuideOpen(true)}
                  >
                    Size guide
                  </button>
                </div>
                <div className="sizes">
                  {product.sizes.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      className={size === sz ? 'on' : ''}
                      onClick={() => setSize(sz)}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
                <div>
                  <div className="eyebrow">Quantity</div>
                  <div className="qty">
                    <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))}>−</button>
                    <span>{qty}</span>
                    <button type="button" onClick={() => setQty((q) => q + 1)}>+</button>
                  </div>
                </div>
              </div>

              <button className="btn btn-block" onClick={addToBag} disabled={availableStock <= 0}>
                {availableStock <= 0 ? 'Out of stock' : 'Add to bag'}
              </button>
            </div>
          </div>

          {/* Customer Feedbacks Section (Full Width) */}
          <div id="reviews" style={{ marginTop: 64, paddingTop: 40, borderTop: '1px solid var(--line)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 22, flexWrap: 'wrap', gap: 14 }}>
              <div>
                <div className="eyebrow">Customer feedbacks · ★ {avgRating} ({reviews.length})</div>
                <h2 style={{ fontSize: 32 }}>Verified feedback</h2>
              </div>
              {eligibleOrderId ? (
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setReviewModalOpen(true)}>
                  Write a review ({eligibleOrderId})
                </button>
              ) : (
                <span className="sm">
                  Reviews are available for customers with a Completed order for this item.
                </span>
              )}
            </div>

            {reviews.length === 0 ? (
              <div className="panel" style={{ textAlign: 'center', padding: 36 }}>
                <p className="sm">
                  No customer feedback yet for {product.name}.
                  {eligibleOrderId ? ' Share your experience using the button above.' : ''}
                </p>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 18 }}>
                {reviews.map((rev) => (
                  <div key={rev.review_id} className="panel" style={{ padding: 24, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                        <span className="stars" style={{ marginBottom: 0 }}>{'★'.repeat(rev.rating)}</span>
                        <span className="sm">{new Date(rev.created_at).toLocaleDateString()}</span>
                      </div>
                      <p style={{ fontSize: 14.5 }}>{rev.comment}</p>
                    </div>
                    <div className="sm">
                      — {rev.author_name}{rev.order_id ? ` · Verified purchase (${rev.order_id})` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {relatedProducts.length > 0 && (
        <section className="block" style={{ paddingTop: 0 }}>
          <div className="wrap">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <div className="eyebrow">Curated for you</div>
                <h2 style={{ fontSize: 30 }}>You may also like</h2>
              </div>
              <Link href={`/?category=${encodeURIComponent(product.category)}`} className="btn btn-link" style={{ fontSize: 11 }}>
                View all {product.category} →
              </Link>
            </div>
            <div className="prod-grid">
              {relatedProducts.map((rel) => {
                const relImg = rel.gallery?.[0]?.url || rel.image_url;
                return (
                  <Link key={rel.product_id} href={`/products/${rel.product_id}`} className="card" style={{ textDecoration: 'none' }}>
                    {relImg ? (
                      <div className="ph" style={{ padding: 0, overflow: 'hidden', aspectRatio: '4 / 5', position: 'relative' }}>
                        <Image
                          src={relImg}
                          alt={rel.name}
                          fill
                          sizes="(max-width: 640px) 50vw, 25vw"
                          unoptimized={relImg.startsWith('data:')}
                          style={{ objectFit: 'cover' }}
                        />
                      </div>
                    ) : (
                      <div className="ph b" style={{ aspectRatio: '4 / 5' }} data-label={rel.category} />
                    )}
                    <h4 style={{ marginTop: 10 }}>{rel.name}</h4>
                    <div className="price">{formatPrice(rel.price)}</div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Mobile Sticky Add to Bag Bar */}
      <div className="mobile-sticky-cta">
        <div>
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>{selectedColor} · {size}</div>
          <div style={{ fontFamily: 'var(--serif)', fontSize: 22, lineHeight: 1.1 }}>{formatPrice(product.price)}</div>
        </div>
        <button
          type="button"
          className="btn"
          disabled={availableStock <= 0}
          onClick={addToBag}
        >
          {availableStock <= 0 ? 'Out of stock' : 'Add to bag'}
        </button>
      </div>

      {/* Write Review Modal (Completed Order Only) */}
      {reviewModalOpen && (
        <div
          className="overlay open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setReviewModalOpen(false);
          }}
        >
          <form className="modal" onSubmit={submitReview}>
            <div className="m-head">
              <h3>Review {product.name}</h3>
              <button type="button" className="x" onClick={() => setReviewModalOpen(false)} aria-label="Close">✕</button>
            </div>
            <div className="m-body" style={{ display: 'grid', gap: 14 }}>
              <p className="sm">Verified purchase from order <b>{eligibleOrderId}</b>.</p>
              {reviewErr && <div style={{ color: 'var(--bad)', fontSize: 13 }}>{reviewErr}</div>}
              <div className="field">
                <label>Rating</label>
                <StarRating value={newRating} onChange={setNewRating} />
              </div>
              <div className="field">
                <label>Your review <span className="req">*</span></label>
                <textarea
                  className="input"
                  required
                  placeholder="Share how this piece fits and feels..."
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                />
              </div>
            </div>
            <div className="m-foot">
              <button type="button" className="btn btn-outline" onClick={() => setReviewModalOpen(false)}>Cancel</button>
              <button type="submit" className="btn">Post review</button>
            </div>
          </form>
        </div>
      )}

      {/* Size Guide Modal */}
      {sizeGuideOpen && (
        <div
          className="overlay open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSizeGuideOpen(false);
          }}
        >
          <div className="modal">
            <div className="m-head">
              <h3>Size guide · Celeste</h3>
              <button className="x" onClick={() => setSizeGuideOpen(false)} aria-label="Close">✕</button>
            </div>
            <div className="m-body">
              <p className="sm" style={{ marginBottom: 14 }}>
                Measurements are in inches (body measurements). Fits true to size.
              </p>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--line)', textAlign: 'left' }}>
                    <th style={{ padding: '8px 6px' }}>Size</th>
                    <th style={{ padding: '8px 6px' }}>Bust / Chest</th>
                    <th style={{ padding: '8px 6px' }}>Waist</th>
                    <th style={{ padding: '8px 6px' }}>Hip</th>
                    <th style={{ padding: '8px 6px' }}>Length</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['XS', '31–32"', '24–25"', '34–35"', '23.5"'],
                    ['S', '33–34"', '26–27"', '36–37"', '24.0"'],
                    ['M', '35–36"', '28–29"', '38–39"', '24.5"'],
                    ['L', '37–39"', '30–32"', '40–42"', '25.5"'],
                    ['XL', '40–42"', '33–35"', '43–45"', '26.5"'],
                  ].map((row) => (
                    <tr key={row[0]} style={{ borderBottom: '1px solid var(--line)' }}>
                      {row.map((cell, idx) => (
                        <td key={idx} style={{ padding: '9px 6px', fontWeight: idx === 0 ? 600 : 400 }}>
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="m-foot">
              <button className="btn" onClick={() => setSizeGuideOpen(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {toastMsg && <div className="toast">{toastMsg}</div>}
    </CustomerShell>
  );
}
