'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import type { AppUser, Order, Product } from '@/lib/types';
import { formatPrice } from '@/lib/format';
import { Reveal } from './Reveal';
import { CustomerThemeButton, useCustomerTheme } from './CustomerThemeToggle';

export interface HydratedCartItem {
  cart_item_id: string;
  product_id: string;
  size: string;
  quantity: number;
  product?: Product;
}

interface CustomerShellProps {
  user: AppUser | null;
  cartItems?: HydratedCartItem[];
  onRefreshCart?: () => void;
  onSearch?: (query: string) => void;
  children: React.ReactNode;
}

export function CustomerShell({
  user,
  cartItems = [],
  onRefreshCart,
  onSearch,
  children,
}: CustomerShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [theme, toggleTheme] = useCustomerTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [shopMenuOpen, setShopMenuOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [activeOrderCount, setActiveOrderCount] = useState(0);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user || user.role_id !== 'ROL-006') return;
    let cancelled = false;
    fetch('/api/orders').then(async (res) => {
      if (!res.ok || cancelled) return;
      const d = await res.json();
      const active = ((d.orders || []) as Order[]).filter(
        (o) =>
          o.status !== 'Cancelled' &&
          !(o.status === 'Completed' && o.fulfillment_status === 'Delivered')
      );
      if (!cancelled) setActiveOrderCount(active.length);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!searchOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSearchOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [searchOpen]);

  const bagCount = cartItems.reduce((sum, it) => sum + it.quantity, 0);
  const subtotal = cartItems.reduce(
    (sum, it) => sum + (it.product?.price || 0) * it.quantity,
    0
  );

  async function updateQty(cartItemId: string, nextQty: number) {
    await fetch('/api/cart', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cart_item_id: cartItemId, quantity: nextQty }),
    });
    onRefreshCart?.();
    router.refresh();
  }

  async function handleSignOut() {
    await fetch('/api/auth/session', { method: 'POST' });
    router.push('/');
    router.refresh();
  }

  return (
    <div className={theme === 'dark' ? 'cust-root dark' : 'cust-root'}>
      <header className="site">
        <div className="wrap">
          <button
            className="mob-toggle"
            aria-label="Open menu"
            onClick={() => setMobileNavOpen(true)}
          >
            <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          <Link className="logo" href="/">
            CELESTE
            <small>BY PABEROLA</small>
          </Link>

          <nav className="main">
            <Link href="/?category=All">New in</Link>
            <Link href="/?category=Tops">Tops</Link>
            <Link href="/?category=Knitwear" className="nav-extra">Knitwear</Link>
            <Link href="/?category=Jeans" className="nav-extra">Jeans</Link>
            <Link href="/?category=Dresses">Dresses</Link>
            <Link href="/?category=Outerwear" className="nav-extra">Outerwear</Link>
            <Link href="/?category=Bags">Bags</Link>
            <div className="nav-shop-more">
              <button type="button" onClick={() => setShopMenuOpen((o) => !o)} aria-expanded={shopMenuOpen}>
                Shop ▾
              </button>
              {shopMenuOpen && (
                <div className="nav-shop-pop" onMouseLeave={() => setShopMenuOpen(false)}>
                  <Link href="/?category=Knitwear" onClick={() => setShopMenuOpen(false)}>Knitwear</Link>
                  <Link href="/?category=Jeans" onClick={() => setShopMenuOpen(false)}>Jeans</Link>
                  <Link href="/?category=Bottoms" onClick={() => setShopMenuOpen(false)}>Bottoms</Link>
                  <Link href="/?category=Outerwear" onClick={() => setShopMenuOpen(false)}>Outerwear</Link>
                  <Link href="/?category=Loungewear" onClick={() => setShopMenuOpen(false)}>Loungewear</Link>
                </div>
              )}
            </div>
          </nav>

          <div className="icons">
            {/* 1. Search toggle */}
            <div ref={searchWrapRef} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              {searchOpen && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (onSearch) {
                      onSearch(searchText);
                      document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    } else {
                      router.push(`/?q=${encodeURIComponent(searchText)}`);
                    }
                  }}
                >
                  <input
                    className="input"
                    autoFocus
                    style={{
                      height: 34,
                      width: 175,
                      fontSize: 13,
                      fontWeight: 400,
                      borderColor: 'var(--line)',
                      padding: '0 10px',
                    }}
                    placeholder="Search Celeste..."
                    value={searchText}
                    onChange={(e) => {
                      setSearchText(e.target.value);
                      onSearch?.(e.target.value);
                    }}
                  />
                </form>
              )}
              <button
                type="button"
                aria-label="Search"
                aria-expanded={searchOpen}
                title={searchOpen ? 'Close search' : 'Search'}
                onClick={() => setSearchOpen((s) => !s)}
              >
                <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-4-4" />
                </svg>
              </button>
            </div>

            {/* 2. Cart / Bag */}
            <button
              aria-label="Open bag"
              title="Bag"
              onClick={() => {
                if (!user) {
                  router.push('/login');
                  return;
                }
                setDrawerOpen(true);
              }}
            >
              <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
                <path d="M5 8h14l-1 12H6z" />
                <path d="M9 8V6a3 3 0 016 0v2" />
              </svg>
              {bagCount > 0 && <span className="badge-n">{bagCount}</span>}
            </button>

            {/* 3. Dark / Light toggle */}
            <CustomerThemeButton theme={theme} onToggle={toggleTheme} />

            {/* 3. Profile Account (icon/avatar only) */}
            {user ? (
              <div className="profile-wrap">
                <button
                  type="button"
                  aria-label="Profile account"
                  title={`${user.full_name} · Account`}
                  onClick={() => setProfileOpen((o) => !o)}
                  style={{ display: 'inline-flex', alignItems: 'center', padding: 0 }}
                >
                  {user.avatar_url ? (
                    <img
                      src={user.avatar_url}
                      alt={user.full_name}
                      style={{ width: 28, height: 28, borderRadius: '50%', objectFit: 'cover', border: '1px solid var(--taupe)' }}
                    />
                  ) : (
                    <span
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: '50%',
                        background: 'var(--sand)',
                        border: '1px solid var(--taupe)',
                        display: 'grid',
                        placeItems: 'center',
                        fontSize: 11,
                        fontWeight: 600,
                      }}
                    >
                      {user.full_name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </button>
                {profileOpen && (
                  <div className="profile-pop">
                    <div style={{ padding: '8px 12px', borderBottom: '1px solid var(--line)', marginBottom: 4 }}>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{user.full_name}</div>
                      <div className="sm" style={{ fontSize: 11 }}>{user.email}</div>
                    </div>
                    <Link
                      href="/orders"
                      onClick={() => setProfileOpen(false)}
                      style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                    >
                      <span>My orders</span>
                      {activeOrderCount > 0 && (
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 600,
                            padding: '1px 7px',
                            borderRadius: 99,
                            background: 'var(--ink)',
                            color: 'var(--btn-text)',
                          }}
                        >
                          {activeOrderCount}
                        </span>
                      )}
                    </Link>
                    <Link href="/account" onClick={() => setProfileOpen(false)}>Account settings</Link>
                    <Link href="/saved" onClick={() => setProfileOpen(false)}>Saved items</Link>
                    <button
                      type="button"
                      style={{ color: 'var(--bad)', borderTop: '1px solid var(--line)', marginTop: 4 }}
                      onClick={handleSignOut}
                    >
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link href="/login" aria-label="Sign in" title="Sign in">
                <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7" />
                </svg>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main key={pathname} className="page-enter">{children}</main>

      <Reveal>
        <footer className="site" style={{ background: 'var(--sand)' }}>
          <div className="wrap">
            <div className="fgrid">
              <div>
                <Link className="logo" href="/" style={{ fontSize: 24, marginBottom: 8 }}>
                  CELESTE
                  <small>BY PABEROLA</small>
                </Link>
                <p className="sm" style={{ maxWidth: 230, marginTop: 12 }}>
                  Timeless, everyday fashion crafted for modern wardrobes.
                </p>
              </div>
              <div>
                <h5>Shop</h5>
                <Link href="/?category=All">New in</Link>
                <Link href="/?category=Dresses">Dresses</Link>
                <Link href="/?category=Tops">Tops</Link>
                <Link href="/?category=Bottoms">Bottoms</Link>
                <Link href="/?category=Blazers">Blazers</Link>
              </div>
              <div>
                <h5>Customer care</h5>
                <Link href={user ? '/orders' : '/login'}>Track order</Link>
                <Link href={user ? '/account' : '/login'}>Account settings</Link>
                <Link href={user ? '/bag' : '/login'}>Your bag</Link>
                <Link href={user ? '/checkout' : '/login'}>Checkout</Link>
              </div>
              <div>
                <h5>About</h5>
                <Link href="/">Our story</Link>
                <Link href="/">Talisay (Main) Branch</Link>
                <Link href="/">Bacolod Branch</Link>
              </div>
              <div>
                <h5>Legal</h5>
                <Link href="/">Terms &amp; conditions</Link>
                <Link href="/">Privacy policy</Link>
              </div>
            </div>
            <div className="legal">
              <span className="sm">© 2026 Celeste by PABEROLA. All rights reserved.</span>
            </div>
          </div>
        </footer>
      </Reveal>

      <div
        className={`drawer-backdrop ${drawerOpen || mobileNavOpen ? 'open' : ''}`}
        onClick={() => {
          setDrawerOpen(false);
          setMobileNavOpen(false);
        }}
        aria-hidden="true"
      />
      <aside className={`drawer-left ${mobileNavOpen ? 'open' : ''}`} aria-label="Mobile navigation">
        <div className="m-head">
          <span className="logo" style={{ fontSize: 22 }}>
            CELESTE
            <small>BY PABEROLA</small>
          </span>
          <button className="x" onClick={() => setMobileNavOpen(false)} aria-label="Close menu">
            <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="m-body" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          <div className="eyebrow">Shop</div>
          {['All', 'Dresses', 'Tops', 'Bottoms', 'Blazers', 'Bags', 'Accessories', 'Shoes'].map((cat) => (
            <Link
              key={cat}
              href={`/?category=${cat}`}
              onClick={() => setMobileNavOpen(false)}
              style={{ textDecoration: 'none', padding: '6px 0', borderBottom: '1px solid var(--line)', fontSize: 15 }}
            >
              {cat === 'All' ? 'New in' : cat}
            </Link>
          ))}
          <div className="eyebrow" style={{ marginTop: 12 }}>Account</div>
          {user && (
            <Link href="/saved" onClick={() => setMobileNavOpen(false)} style={{ textDecoration: 'none', padding: '6px 0' }}>
              Saved items
            </Link>
          )}
          <Link href={user ? '/orders' : '/login'} onClick={() => setMobileNavOpen(false)} style={{ textDecoration: 'none', padding: '6px 0' }}>
            My orders
          </Link>
          <Link href={user ? '/account' : '/login'} onClick={() => setMobileNavOpen(false)} style={{ textDecoration: 'none', padding: '6px 0' }}>
            Account settings
          </Link>
        </div>
      </aside>
      <aside className={`drawer ${drawerOpen ? 'open' : ''}`} aria-label="Bag">
        <div className="m-head">
          <h3>Your bag ({bagCount})</h3>
          <button className="x" onClick={() => setDrawerOpen(false)} aria-label="Close bag">
            <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="m-body">
          {cartItems.length === 0 ? (
            <p className="sm">Your bag is currently empty.</p>
          ) : (
            cartItems.map((item) => (
              <div key={item.cart_item_id} className="order" style={{ gridTemplateColumns: '70px 1fr auto' }}>
                {item.product?.image_url ? (
                  <div className="ph" style={{ padding: 0, overflow: 'hidden', position: 'relative' }}>
                    <Image
                      src={item.product.image_url}
                      alt={item.product.name}
                      fill
                      sizes="70px"
                      unoptimized={item.product.image_url.startsWith('data:')}
                      style={{ objectFit: 'cover' }}
                    />
                  </div>
                ) : (
                  <div className="ph b" data-label="" />
                )}
                <div>
                  <b style={{ fontWeight: 500, fontSize: 14 }}>{item.product?.name}</b>
                  <p className="sm">Size {item.size}</p>
                  <div className="qty" style={{ marginTop: 6 }}>
                    <button onClick={() => updateQty(item.cart_item_id, item.quantity - 1)}>−</button>
                    <span>{item.quantity}</span>
                    <button onClick={() => updateQty(item.cart_item_id, item.quantity + 1)}>+</button>
                  </div>
                </div>
                <div>{formatPrice((item.product?.price || 0) * item.quantity)}</div>
              </div>
            ))
          )}
        </div>
        <div className="m-foot" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
            <span>Subtotal</span>
            <b style={{ fontWeight: 500 }}>{formatPrice(subtotal)}</b>
          </div>
          <Link
            href={user ? '/checkout' : '/login'}
            className="btn btn-block"
            onClick={() => setDrawerOpen(false)}
          >
            Checkout
          </Link>
        </div>
      </aside>
    </div>
  );
}
