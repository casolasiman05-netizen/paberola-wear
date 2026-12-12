'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import type { AppUser, Order, Product } from '@/lib/types';
import { getSwatchColor } from '@/lib/colors';
import { formatPrice } from '@/lib/format';
import { CustomerShell, type HydratedCartItem } from './CustomerShell';
import { EditorialSlideshow } from './EditorialSlideshow';
import { Reveal } from './Reveal';

const CATEGORIES = ['All', 'Tops', 'Knitwear', 'Jeans', 'Bottoms', 'Dresses', 'Outerwear', 'Loungewear', 'Bags'];

interface StorefrontClientProps {
  initialUser: AppUser | null;
  initialProducts: Product[];
  stockByProduct?: Record<string, number>;
  initialCategory?: string;
  initialQuery?: string;
}

export function StorefrontClient({
  initialUser,
  initialProducts,
  stockByProduct = {},
  initialCategory = 'All',
  initialQuery = '',
}: StorefrontClientProps) {
  const router = useRouter();
  const [category, setCategory] = useState(initialCategory);
  const [search, setSearch] = useState(initialQuery);
  const [sizeFilter, setSizeFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc'>('featured');
  const [cartItems, setCartItems] = useState<HydratedCartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [activeOrdersCount, setActiveOrdersCount] = useState(0);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [quickProduct, setQuickProduct] = useState<Product | null>(null);
  const [quickSize, setQuickSize] = useState('M');
  const [quickColor, setQuickColor] = useState('Cream');
  const [quickImgIdx, setQuickImgIdx] = useState(0);
  const [quickQty, setQuickQty] = useState(1);
  const [cardColorIdx, setCardColorIdx] = useState<Record<string, number>>({});
  const [hoveredProductId, setHoveredProductId] = useState<string | null>(null);
  const [brokenImgs, setBrokenImgs] = useState<Record<string, boolean>>({});
  const [toastMsg, setToastMsg] = useState('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2200);
  };

  const refreshCustomerState = useCallback(async () => {
    if (!initialUser) return;
    const [cartRes, wishRes] = await Promise.all([fetch('/api/cart'), fetch('/api/wishlist')]);
    if (cartRes.ok) {
      const c = await cartRes.json();
      setCartItems(c.items || []);
    }
    if (wishRes.ok) {
      const w = await wishRes.json();
      setWishlist(w.productIds || []);
    }
  }, [initialUser]);

  useEffect(() => {
    if (!initialUser) return;
    let cancelled = false;
    Promise.all([fetch('/api/cart'), fetch('/api/wishlist'), fetch('/api/orders')]).then(async ([cartRes, wishRes, ordRes]) => {
      if (cancelled) return;
      if (cartRes.ok) {
        const c = await cartRes.json();
        if (!cancelled) setCartItems(c.items || []);
      }
      if (wishRes.ok) {
        const w = await wishRes.json();
        if (!cancelled) setWishlist(w.productIds || []);
      }
      if (ordRes.ok && initialUser.role_id === 'ROL-006') {
        const o = await ordRes.json();
        const active = ((o.orders || []) as Order[]).filter(
          (ord) =>
            ord.status !== 'Cancelled' &&
            !(ord.status === 'Completed' && ord.fulfillment_status === 'Delivered')
        );
        if (!cancelled) setActiveOrdersCount(active.length);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [initialUser]);

  const filteredProducts = initialProducts
    .filter((p) => {
      const matchCat = category === 'All' || p.category.toLowerCase() === category.toLowerCase();
      const matchSize = sizeFilter === 'All' || p.sizes.includes(sizeFilter);
      const matchQ =
        !search.trim() ||
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.category.toLowerCase().includes(search.toLowerCase());
      return matchCat && matchSize && matchQ;
    })
    .sort((a, b) => {
      if (sortBy === 'price-asc') return a.price - b.price;
      if (sortBy === 'price-desc') return b.price - a.price;
      return 0;
    });

  async function handleAddToBag(product: Product, size = 'M', quantity = 1) {
    if (!initialUser) {
      router.push('/login');
      return;
    }
    const res = await fetch('/api/cart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: product.product_id, size, quantity }),
    });
    if (res.ok) {
      showToast(`Added ${product.name} to bag`);
      setQuickProduct(null);
      await refreshCustomerState();
    } else {
      const err = await res.json();
      showToast(err.error || 'Could not add to bag');
    }
  }

  async function handleToggleHeart(productId: string) {
    if (!initialUser) {
      router.push('/login');
      return;
    }
    const res = await fetch('/api/wishlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: productId }),
    });
    if (res.ok) {
      const data = await res.json();
      showToast(data.saved ? 'Saved to your wishlist' : 'Removed from wishlist');
      await refreshCustomerState();
    }
  }

  return (
    <CustomerShell
      user={initialUser}
      cartItems={cartItems}
      onRefreshCart={refreshCustomerState}
      onSearch={(q) => setSearch(q)}
    >
      {initialUser && activeOrdersCount > 0 && !bannerDismissed && (
        <div
          style={{
            background: 'var(--sand)',
            borderBottom: '1px solid var(--line)',
            padding: '8px 0',
            fontSize: 12,
          }}
        >
          <div className="wrap" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--ok)', display: 'inline-block' }} />
              <span>
                You have <b>{activeOrdersCount}</b> active {activeOrdersCount === 1 ? 'order' : 'orders'} in progress.
              </span>
              <Link href="/orders" style={{ fontWeight: 600, textDecoration: 'underline' }}>
                Track order →
              </Link>
            </div>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              aria-label="Dismiss active order banner"
              style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--muted)', fontSize: 13 }}
            >
              ✕
            </button>
          </div>
        </div>
      )}

      <section className="hero">
        <div className="wrap">
          <div>
            {initialUser && (
              <div className="eyebrow" style={{ marginBottom: 12 }}>
                Welcome back, {initialUser.full_name.split(' ')[0]}
              </div>
            )}
            <h1>
              Timeless style.
              <br />
              Modern elegance.
            </h1>
            <p>Elevated everyday pieces, designed to make you feel confident.</p>
            <div className="row">
              <a className="btn" href="#catalog">
                Shop new arrivals
              </a>
              <button className="btn-link btn" onClick={() => setCategory('All')}>
                Explore collections →
              </button>
            </div>
          </div>
          <EditorialSlideshow
            className="ph"
            intervalMs={4000}
            slides={[
              { src: '/visuals/hero-group-sitting.jpg', alt: 'Celeste studio group sitting and standing in tailored cream and espresso looks' },
              { src: '/visuals/hero-duo-blazers.jpg', alt: 'Celeste duo in espresso and taupe tailored blazers' },
              { src: '/visuals/hero-duo-linen.jpg', alt: 'Celeste trio in warm minimalist linen sets' },
            ]}
          />
        </div>
      </section>

      <section className="block" style={{ paddingBottom: 24 }}>
        <div className="wrap">
          <div className="cats">
            {CATEGORIES.filter((c) => c !== 'All').map((cat) => (
              <button
                key={cat}
                className={category === cat ? 'on' : ''}
                onClick={() => {
                  setCategory(category === cat ? 'All' : cat);
                  document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              >
                <div className="circ">
                  {cat === 'Tops' && (
                    <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round">
                      <path d="M8 3l-5 3 2 4 3-1v12h8V9l3 1 2-4-5-3a4 4 0 01-8 0z" />
                    </svg>
                  )}
                  {cat === 'Knitwear' && (
                    <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round">
                      <path d="M8 3h8l4 5-2 3-2-1v11H8V10l-2 1-2-3 4-5z" />
                      <path d="M9 7h6M9 11h6" />
                    </svg>
                  )}
                  {cat === 'Jeans' && (
                    <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round">
                      <path d="M7 3h10l1 18h-4.5L12 11l-1.5 10H6L7 3z" />
                      <path d="M7 7h10" />
                    </svg>
                  )}
                  {cat === 'Bottoms' && (
                    <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round">
                      <path d="M6 3h12l1 18h-5l-2-10-2 10H5L6 3z" />
                    </svg>
                  )}
                  {cat === 'Dresses' && (
                    <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round">
                      <path d="M9 3h6l-1 5 4 13H6l4-13-1-5z" />
                    </svg>
                  )}
                  {cat === 'Outerwear' && (
                    <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round">
                      <path d="M8 3l-5 3 1 14h5v-7l3-4 3 4v7h5l1-14-5-3-4 5-4-5z" />
                    </svg>
                  )}
                  {cat === 'Loungewear' && (
                    <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round">
                      <path d="M8 4a4 4 0 018 0l4 3-2 4-2-1v10H8V10l-2 1-2-4 4-3z" />
                    </svg>
                  )}
                  {cat === 'Bags' && (
                    <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round">
                      <path d="M5 8h14l-1 12H6L5 8z" />
                      <path d="M9 8V6a3 3 0 016 0v2" />
                    </svg>
                  )}
                </div>
                {cat}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="block" id="catalog" style={{ paddingTop: 16 }}>
        <div className="wrap">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h2 style={{ fontSize: 32 }}>
                {category === 'All' ? 'New arrivals' : category}
              </h2>
              <p className="sm">
                {filteredProducts.length} {filteredProducts.length === 1 ? 'piece' : 'pieces'} available
                {search ? ` matching "${search}"` : ''}
              </p>
            </div>
          </div>

          <div className="filter-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <label htmlFor="size-filter-select" className="sm" style={{ letterSpacing: '0.08em', textTransform: 'uppercase', fontSize: 11 }}>
                Size
              </label>
              <select
                id="size-filter-select"
                className="input"
                value={sizeFilter}
                onChange={(e) => setSizeFilter(e.target.value)}
                style={{ width: 132, height: 36, padding: '0 12px', fontSize: 12 }}
              >
                <option value="All">All sizes</option>
                <option value="XS">XS</option>
                <option value="S">S</option>
                <option value="M">M</option>
                <option value="L">L</option>
                <option value="XL">XL</option>
              </select>
            </div>
            <div className="pill-group" role="group" aria-label="Sort products">
              <span className="sm" style={{ marginRight: 6 }}>Sort</span>
              {[
                { id: 'featured', label: 'Featured' },
                { id: 'price-asc', label: 'Price ↑' },
                { id: 'price-desc', label: 'Price ↓' },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`pill-btn ${sortBy === s.id ? 'on' : ''}`}
                  onClick={() => setSortBy(s.id as 'featured' | 'price-asc' | 'price-desc')}
                >
                  {s.label}
                </button>
              ))}
              {(category !== 'All' || sizeFilter !== 'All' || search) && (
                <button
                  type="button"
                  className="btn btn-link"
                  style={{ fontSize: 11, marginLeft: 8 }}
                  onClick={() => {
                    setCategory('All');
                    setSizeFilter('All');
                    setSearch('');
                  }}
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="panel" style={{ textAlign: 'center', padding: '44px 24px', display: 'grid', gap: 12, justifyItems: 'center' }}>
              <h3 style={{ fontSize: 26 }}>No pieces match</h3>
              <p className="sm">Try adjusting your category, size, or search terms to explore more of Celeste.</p>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setCategory('All');
                  setSizeFilter('All');
                  setSearch('');
                }}
              >
                Reset filters
              </button>
            </div>
          ) : (
          <div className="prod-grid">
            {filteredProducts.map((p, idx) => {
              const saved = wishlist.includes(p.product_id);
              const toneClass = ['', 'b', 'c', 'd'][idx % 4];
              const gal = p.gallery && p.gallery.length > 0 ? p.gallery : [];
              const activeIdx = cardColorIdx[p.product_id] ?? 0;
              const activeVariant = gal[activeIdx] || gal[0];
              const activeColorName = activeVariant?.color || p.colors?.[activeIdx] || p.colors?.[0] || 'Cream';
              const activeSeason = activeVariant?.season || '';
              const activeImgSrc = activeVariant?.url || p.image_url;
              const altIdx = gal.length > 1 ? (activeIdx + 1) % gal.length : -1;
              const altVariant = altIdx >= 0 ? gal[altIdx] : null;
              const altImgSrc = altVariant?.url || null;
              const isHovered = hoveredProductId === p.product_id && Boolean(altImgSrc && !brokenImgs[altImgSrc]);
              const isBroken = activeImgSrc ? brokenImgs[activeImgSrc] : true;
              const avail = stockByProduct[p.product_id] ?? 10;

              return (
                <div
                  key={p.product_id}
                  className="card"
                  onMouseEnter={() => setHoveredProductId(p.product_id)}
                  onMouseLeave={() => setHoveredProductId((cur) => (cur === p.product_id ? null : cur))}
                >
                  <div style={{ position: 'relative' }}>
                    <Link href={`/products/${p.product_id}`} style={{ textDecoration: 'none', display: 'block', position: 'relative' }}>
                      {activeImgSrc && !isBroken ? (
                        <div className="ph" style={{ padding: 0, overflow: 'hidden', aspectRatio: '4 / 5', position: 'relative' }}>
                          <Image
                            src={activeImgSrc}
                            alt={`${p.name} - ${activeColorName}`}
                            fill
                            sizes="(max-width: 640px) 50vw, (max-width: 980px) 50vw, 25vw"
                            unoptimized={activeImgSrc.startsWith('data:')}
                            onError={() => setBrokenImgs((prev) => ({ ...prev, [activeImgSrc]: true }))}
                            style={{
                              objectFit: 'cover',
                              transition: 'opacity 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
                              opacity: isHovered ? 0 : 1,
                            }}
                          />
                          {altImgSrc && !brokenImgs[altImgSrc] && (
                            <Image
                              src={altImgSrc}
                              alt={`${p.name} - ${altVariant?.color || 'Alternate'}`}
                              fill
                              sizes="(max-width: 640px) 50vw, (max-width: 980px) 50vw, 25vw"
                              unoptimized={altImgSrc.startsWith('data:')}
                              onError={() => setBrokenImgs((prev) => ({ ...prev, [altImgSrc]: true }))}
                              style={{
                                objectFit: 'cover',
                                transition: 'opacity 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
                                opacity: isHovered ? 1 : 0,
                                pointerEvents: 'none',
                              }}
                            />
                          )}
                        </div>
                      ) : (
                        <div
                          className={`ph ${toneClass}`}
                          style={{
                            aspectRatio: '4 / 5',
                            background: activeVariant?.hex
                              ? `linear-gradient(155deg, ${activeVariant.hex}2e, ${activeVariant.hex}66)`
                              : undefined,
                          }}
                          data-label={`${p.type || p.category} · ${activeColorName}`}
                        />
                      )}
                      {(activeSeason || p.type) && (
                        <span
                          style={{
                            position: 'absolute',
                            top: 10,
                            left: 10,
                            padding: '3px 8px',
                            fontSize: 10,
                            letterSpacing: '0.08em',
                            textTransform: 'uppercase',
                            background: 'var(--surface)',
                            color: 'var(--ink)',
                            border: '1px solid var(--line)',
                          }}
                        >
                          {activeSeason || p.type}
                        </span>
                      )}
                    </Link>
                    <div className="card-hover-actions">
                      <button
                        type="button"
                        className="btn btn-light btn-sm"
                        style={{ padding: '0 8px', height: 30, fontSize: 10 }}
                        disabled={avail <= 0}
                        onClick={() => handleAddToBag(p, `${p.sizes[0] || 'M'} · ${activeColorName}`, 1)}
                      >
                        {avail <= 0 ? 'Sold out' : 'Quick add'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ padding: '0 8px', height: 30, fontSize: 10 }}
                        onClick={() => {
                          setQuickProduct(p);
                          setQuickSize(p.sizes[0] || 'M');
                          setQuickColor(activeColorName);
                          setQuickImgIdx(activeIdx);
                          setQuickQty(1);
                        }}
                      >
                        Quick view
                      </button>
                    </div>
                  </div>
                  {initialUser && (
                    <button
                      className={`heart ${saved ? 'on' : ''}`}
                      aria-label={saved ? 'Saved' : 'Save'}
                      onClick={() => handleToggleHeart(p.product_id)}
                    >
                      <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
                        <path d="M12 20s-8-4.8-8-11a4.5 4.5 0 018-2.7A4.5 4.5 0 0120 9c0 6.2-8 11-8 11z" />
                      </svg>
                    </button>
                  )}
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 10 }}>
                    {(gal.length > 0 ? gal : (p.colors || []).map((c) => ({ color: c, hex: getSwatchColor(c) }))).map((v, vIdx) => {
                      const cName = v.color || `Color ${vIdx + 1}`;
                      const hex = v.hex || getSwatchColor(cName);
                      const isSel = vIdx === activeIdx;
                      return (
                        <button
                          key={cName}
                          type="button"
                          title={cName}
                          aria-label={`Select ${cName}`}
                          onClick={() => setCardColorIdx((prev) => ({ ...prev, [p.product_id]: vIdx }))}
                          style={{
                            width: 16,
                            height: 16,
                            borderRadius: '50%',
                            padding: 0,
                            background: hex,
                            border: '1px solid rgba(35, 27, 22, 0.25)',
                            boxShadow: isSel ? '0 0 0 1.5px var(--surface), 0 0 0 3px var(--ink)' : 'none',
                            cursor: 'pointer',
                          }}
                        />
                      );
                    })}
                  </div>
                  <Link href={`/products/${p.product_id}`} style={{ textDecoration: 'none' }}>
                    <h4 style={{ marginTop: 6 }}>{p.name}</h4>
                  </Link>
                  <div className="price">{formatPrice(p.price)}</div>
                </div>
              );
            })}
          </div>
          )}
        </div>
      </section>

      <Reveal>
        <section className="block" style={{ paddingTop: 0 }}>
          <div className="wrap promo">
          <div className="a">
            <div className="txt">
              <h3>
                Summer
                <br />
                essentials
              </h3>
              <span className="sm" style={{ color: '#e9dccd' }}>
                Light. Effortless. Essential.
              </span>
              <span className="off">UP TO 30% OFF</span>
              <button className="btn-link btn" style={{ color: '#fff', alignSelf: 'flex-start' }} onClick={() => setCategory('Dresses')}>
                Shop now →
              </button>
            </div>
            <div className="ph" style={{ padding: 0, overflow: 'hidden', position: 'relative' }}>
              <Image
                src="/visuals/promo-summer.jpg"
                alt="Summer essentials campaign"
                fill
                sizes="(max-width: 980px) 100vw, 25vw"
                style={{ objectFit: 'cover' }}
              />
            </div>
          </div>
          <div className="b">
            <div className="txt">
              <h3>
                Tailored Blazers
                <br />
                &amp; Bags
              </h3>
              <span className="sm" style={{ color: '#f3eadf' }}>
                Structured silhouettes &amp; everyday carry.
              </span>
              <button className="btn-link btn" style={{ color: '#fff', alignSelf: 'flex-start' }} onClick={() => setCategory('Outerwear')}>
                Shop outerwear →
              </button>
            </div>
            <div className="ph" style={{ padding: 0, overflow: 'hidden', position: 'relative' }}>
              <Image
                src="/visuals/promo-tailored.jpg"
                alt="Tailored Blazers and Bags campaign"
                fill
                sizes="(max-width: 980px) 100vw, 25vw"
                style={{ objectFit: 'cover' }}
              />
            </div>
          </div>
          </div>
        </section>
      </Reveal>

      <Reveal delay={60}>
        <section className="block" style={{ paddingTop: 0 }}>
          <div className="wrap">
            <h2 className="sec-title">Styled by you · @celestebypaberola</h2>
            <div className="ig" style={{ gridTemplateColumns: 'repeat(5, 1fr)', maxWidth: 880, margin: '0 auto', gap: 12 }}>
              {[
                { src: '/visuals/look-01.jpg', label: 'Look 01 · Oat Blazer' },
                { src: '/visuals/look-02.jpg', label: 'Look 02 · Cream Linen' },
                { src: '/visuals/look-03.jpg', label: 'Look 03 · Espresso Knit' },
                { src: '/visuals/look-04.jpg', label: 'Look 04 · Charcoal Overcoat' },
                { src: '/visuals/hero-editorial.jpg', label: 'Look 05 · Tailored Duo' },
              ].map((look) => (
                <div
                  key={look.label}
                  className="ph"
                  style={{ padding: 0, overflow: 'hidden', position: 'relative', aspectRatio: '4 / 5' }}
                >
                  <Image
                    src={look.src}
                    alt={look.label}
                    fill
                    sizes="(max-width: 640px) 50vw, 180px"
                    style={{ objectFit: 'cover' }}
                  />
                </div>
              ))}
            </div>
          </div>
        </section>
      </Reveal>

      <Reveal delay={80}>
        <section className="block" style={{ paddingTop: 12, paddingBottom: 68 }}>
          <div className="wrap">
            <div className="eyebrow" style={{ textAlign: 'center' }}>Testimonials</div>
            <h2 className="sec-title">What our customers say</h2>
            <div className="reviews">
              {[
                { quote: '“The quality is incredible and the styles are so timeless. I wear it all the time.”', name: 'Sophia L.' },
                { quote: '“Beautiful pieces, fast shipping and amazing customer service.”', name: 'Jessica M.' },
                { quote: '“I feel so confident in everything I ordered. Worth every peso.”', name: 'Ava T.' },
              ].map((r, idx) => (
                <Reveal key={r.name} delay={idx * 90}>
                  <div className="rev">
                    <div>
                      <div className="stars">★★★★★</div>
                      <p>{r.quote}</p>
                    </div>
                    <div className="who"><i className="av" />{r.name}</div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      </Reveal>

      {quickProduct && (
        <div
          className="overlay open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuickProduct(null);
          }}
        >
          <div className="modal lg">
            <div className="m-head">
              <h3>{quickProduct.name}</h3>
              <button className="x" onClick={() => setQuickProduct(null)} aria-label="Close">
                <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            <div className="m-body">
              {(() => {
                const qColors = quickProduct.colors && quickProduct.colors.length > 0 ? quickProduct.colors : ['Cream', 'Espresso'];
                const qGallery =
                  quickProduct.gallery && quickProduct.gallery.length > 0
                    ? quickProduct.gallery
                    : quickProduct.image_url
                    ? [{ url: quickProduct.image_url, color: qColors[0] }]
                    : [];
                const activeQuickImg = qGallery[quickImgIdx] || qGallery[0];
                return (
                  <div className="qv">
                    <div style={{ display: 'grid', gap: 10 }}>
                      {activeQuickImg ? (
                        <div className="ph" style={{ padding: 0, overflow: 'hidden', border: '1px solid var(--line)', position: 'relative', aspectRatio: '4 / 5' }}>
                          <Image
                            src={activeQuickImg.url}
                            alt={`${quickProduct.name} - ${activeQuickImg.color || quickColor}`}
                            fill
                            sizes="(max-width: 980px) 90vw, 380px"
                            unoptimized={activeQuickImg.url.startsWith('data:')}
                            style={{ objectFit: 'cover' }}
                          />
                        </div>
                      ) : (
                        <div className="ph b" data-label={`${quickProduct.product_id} · ${quickColor}`} />
                      )}
                      {qGallery.length > 1 && (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          {qGallery.map((g, gIdx) => (
                            <button
                              key={`${g.url.slice(0, 20)}-${gIdx}`}
                              type="button"
                              onClick={() => {
                                setQuickImgIdx(gIdx);
                                if (g.color) setQuickColor(g.color);
                              }}
                              style={{
                                width: 52,
                                height: 64,
                                padding: 0,
                                border: quickImgIdx === gIdx ? '2px solid var(--ink)' : '1px solid var(--line)',
                                background: 'var(--surface)',
                                cursor: 'pointer',
                                overflow: 'hidden',
                                position: 'relative',
                              }}
                            >
                              <Image
                                src={g.url}
                                alt={g.color || `View ${gIdx + 1}`}
                                fill
                                sizes="52px"
                                unoptimized={g.url.startsWith('data:')}
                                style={{ objectFit: 'cover' }}
                              />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
                      <div style={{ fontFamily: 'var(--serif)', fontSize: 28 }}>
                        {formatPrice(quickProduct.price)}
                      </div>
                      <p className="sm" style={{ color: 'var(--ink)' }}>
                        {quickProduct.description}
                      </p>
                      <div>
                        <div className="eyebrow" style={{ marginBottom: 8 }}>Color · {quickColor}</div>
                        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                          {qColors.map((c, cIdx) => {
                            const isSelected = quickColor === c;
                            return (
                              <button
                                key={c}
                                type="button"
                                title={c}
                                aria-label={`Color ${c}`}
                                aria-pressed={isSelected}
                                onClick={() => {
                                  setQuickColor(c);
                                  const idx = qGallery.findIndex(
                                    (g) => g.color?.trim().toLowerCase() === c.trim().toLowerCase()
                                  );
                                  if (idx >= 0) {
                                    setQuickImgIdx(idx);
                                  } else if (qGallery[cIdx]) {
                                    setQuickImgIdx(cIdx);
                                  }
                                }}
                                style={{
                                  width: 30,
                                  height: 30,
                                  borderRadius: '50%',
                                  padding: 0,
                                  background: getSwatchColor(c),
                                  border: '1px solid rgba(35, 27, 22, 0.25)',
                                  boxShadow: isSelected
                                    ? '0 0 0 2px var(--surface), 0 0 0 4px var(--ink)'
                                    : 'none',
                                  cursor: 'pointer',
                                  transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                                }}
                              />
                            );
                          })}
                        </div>
                      </div>
                      <div>
                        <div className="eyebrow">Size</div>
                        <div className="sizes">
                          {quickProduct.sizes.map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              className={quickSize === sz ? 'on' : ''}
                              onClick={() => setQuickSize(sz)}
                            >
                              {sz}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <div className="eyebrow">Quantity</div>
                        <div className="qty">
                          <button type="button" onClick={() => setQuickQty((q) => Math.max(1, q - 1))}>−</button>
                          <span>{quickQty}</span>
                          <button type="button" onClick={() => setQuickQty((q) => q + 1)}>+</button>
                        </div>
                      </div>
                      <div>
                        <div className="eyebrow">Availability</div>
                        {(() => {
                          const avail = stockByProduct[quickProduct.product_id] ?? 10;
                          if (avail <= 0) return <span className="pill p-cancel">Out of stock</span>;
                          if (avail <= quickProduct.reorder_level) return <span className="pill p-pending">Low stock · {avail} left</span>;
                          return <span className="pill p-done">In stock · {avail} available</span>;
                        })()}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
            <div className="m-foot">
              <button className="btn btn-outline" onClick={() => setQuickProduct(null)}>
                Keep browsing
              </button>
              <button
                className="btn"
                disabled={(stockByProduct[quickProduct.product_id] ?? 10) <= 0}
                onClick={() => handleAddToBag(quickProduct, `${quickSize} · ${quickColor}`, quickQty)}
              >
                {(stockByProduct[quickProduct.product_id] ?? 10) <= 0 ? 'Out of stock' : 'Add to bag'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMsg && <div className="toast">{toastMsg}</div>}
    </CustomerShell>
  );
}
