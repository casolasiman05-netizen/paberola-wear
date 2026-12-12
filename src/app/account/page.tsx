'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { AppUser, CustomerAddress, Order, Product } from '@/lib/types';
import { readImageFile } from '@/lib/image-upload';
import { CustomerShell } from '@/components/CustomerShell';
import { StarRating } from '@/components/StarRating';
import { formatPrice } from '@/lib/format';

export default function AccountPage() {
  const router = useRouter();
  const [user, setUser] = useState<AppUser | null>(null);
  const [activeTab, setActiveTab] = useState<'profile' | 'addresses' | 'orders' | 'saved'>('profile');
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [addrModalOpen, setAddrModalOpen] = useState(false);
  const [editingAddr, setEditingAddr] = useState<CustomerAddress | null>(null);
  const [aName, setAName] = useState('');
  const [aContact, setAContact] = useState('');
  const [aStreet, setAStreet] = useState('');
  const [aBarangay, setABarangay] = useState('');
  const [aCity, setACity] = useState('Talisay City');
  const [aProvince, setAProvince] = useState('Negros Occidental');
  const [aPostal, setAPostal] = useState('6115');
  const [aDefault, setADefault] = useState(true);
  const [orders, setOrders] = useState<Order[]>([]);
  const [savedProducts, setSavedProducts] = useState<Product[]>([]);
  const [fullName, setFullName] = useState('');
  const [contactNo, setContactNo] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Change password modal
  const [pwOpen, setPwOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwErr, setPwErr] = useState('');

  // Deactivate account modal
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [deactivatePw, setDeactivatePw] = useState('');
  const [deactivateErr, setDeactivateErr] = useState('');
  const [deactivating, setDeactivating] = useState(false);

  // Review modal for received/completed items
  const [reviewTarget, setReviewTarget] = useState<{
    orderId: string;
    productId: string;
    productName: string;
  } | null>(null);
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');

  useEffect(() => {
    Promise.all([
      fetch('/api/auth/session').then((r) => r.json()),
      fetch('/api/orders').then((r) => (r.ok ? r.json() : { orders: [] })),
      fetch('/api/wishlist').then((r) => (r.ok ? r.json() : { productIds: [] })),
      fetch('/api/products').then((r) => (r.ok ? r.json() : { products: [] })),
      fetch('/api/addresses').then((r) => (r.ok ? r.json() : { addresses: [] })),
    ]).then(([d, o, w, p, ad]) => {
      if (!d.user) {
        router.push('/login');
        return;
      }
      setUser(d.user);
      setFullName(d.user.full_name || '');
      setContactNo(d.user.contact_no || '');
      setAvatarUrl(d.user.avatar_url ?? null);
      setOrders(o.orders || []);
      const ids = (w.productIds || []) as string[];
      setSavedProducts(((p.products || []) as Product[]).filter((pr) => ids.includes(pr.product_id)));
      setAddresses(ad.addresses || []);
    });
  }, [router]);

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr('');
    try {
      const dataUrl = await readImageFile(file);
      setAvatarUrl(dataUrl);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Invalid image.');
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    setErr('');
    const res = await fetch('/api/account', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name: fullName, contact_no: contactNo, avatar_url: avatarUrl }),
    });
    const d = await res.json();
    if (!res.ok) setErr(d.error || 'Update failed');
    else {
      setUser((prev) => (prev ? { ...prev, full_name: fullName, contact_no: contactNo, avatar_url: avatarUrl } : prev));
      setMsg('Account settings saved.');
    }
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwErr('');
    if (newPassword.length < 8) {
      setPwErr('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwErr('Passwords do not match.');
      return;
    }
    const res = await fetch('/api/account', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: newPassword }),
    });
    const d = await res.json();
    if (!res.ok) {
      setPwErr(d.error || 'Failed to update password.');
      return;
    }
    setPwOpen(false);
    setNewPassword('');
    setConfirmPassword('');
    setMsg('Password updated.');
  }

  async function handleDeactivateAccount(e: React.FormEvent) {
    e.preventDefault();
    setDeactivateErr('');
    if (!deactivatePw) {
      setDeactivateErr('Please enter your current password.');
      return;
    }
    setDeactivating(true);
    try {
      const res = await fetch('/api/account/deactivate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: deactivatePw }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDeactivateErr(data.error || 'Could not deactivate account.');
        return;
      }
      router.push('/login');
      router.refresh();
    } finally {
      setDeactivating(false);
    }
  }

  async function submitOrderReview(e: React.FormEvent) {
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
      const targetProdId = reviewTarget.productId;
      setReviewTarget(null);
      setRevComment('');
      router.push(`/products/${targetProdId}#reviews`);
    }
  }

  async function removeSaved(productId: string) {
    const res = await fetch('/api/wishlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: productId }),
    });
    if (res.ok) {
      setSavedProducts((prev) => prev.filter((p) => p.product_id !== productId));
    }
  }

  async function reloadAddresses() {
    const res = await fetch('/api/addresses');
    if (res.ok) {
      const d = await res.json();
      setAddresses(d.addresses || []);
    }
  }

  function openAddAddress() {
    setEditingAddr(null);
    setAName(fullName);
    setAContact(contactNo);
    setAStreet('');
    setABarangay('');
    setACity('Talisay City');
    setAProvince('Negros Occidental');
    setAPostal('6115');
    setADefault(addresses.length === 0);
    setAddrModalOpen(true);
  }

  function openEditAddress(addr: CustomerAddress) {
    setEditingAddr(addr);
    setAName(addr.full_name);
    setAContact(addr.contact_no);
    setAStreet(addr.street_address);
    setABarangay(addr.barangay);
    setACity(addr.city);
    setAProvince(addr.province);
    setAPostal(addr.postal_code || '');
    setADefault(addr.is_default);
    setAddrModalOpen(true);
  }

  async function saveAddress(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      address_id: editingAddr?.address_id,
      full_name: aName,
      contact_no: aContact,
      street_address: aStreet,
      barangay: aBarangay,
      city: aCity,
      province: aProvince,
      postal_code: aPostal,
      is_default: aDefault,
    };
    const res = await fetch('/api/addresses', {
      method: editingAddr ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setAddrModalOpen(false);
      await reloadAddresses();
      setMsg(editingAddr ? 'Address updated.' : 'Address added.');
    }
  }

  async function setDefaultAddress(addressId: string) {
    const res = await fetch('/api/addresses', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address_id: addressId, is_default: true }),
    });
    if (res.ok) {
      await reloadAddresses();
      setMsg('Default address updated.');
    }
  }

  async function deactivateAddress(addressId: string) {
    const res = await fetch('/api/addresses', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address_id: addressId, status: 'Inactive' }),
    });
    if (res.ok) {
      await reloadAddresses();
      setMsg('Address removed.');
    }
  }

  const activeOrdersList = orders.filter(
    (o) =>
      o.status !== 'Cancelled' &&
      !(o.status === 'Completed' && o.fulfillment_status === 'Delivered')
  );
  const pastOrdersCount = orders.length - activeOrdersList.length;

  return (
    <CustomerShell user={user}>
      <section className="block" style={{ paddingTop: 36 }}>
        <div className="wrap" style={{ maxWidth: 1020 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 18, flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div className="eyebrow">Account hub</div>
              <h1 style={{ fontSize: 38 }}>Account settings</h1>
            </div>
            <Link href="/" className="btn btn-outline btn-sm">
              ← Back to storefront
            </Link>
          </div>

          {/* Mini Navigation Bar */}
          <nav className="mini-nav" aria-label="Account sections">
            <button type="button" className={activeTab === 'profile' ? 'on' : ''} onClick={() => setActiveTab('profile')}>
              Profile &amp; security
            </button>
            <button type="button" className={activeTab === 'addresses' ? 'on' : ''} onClick={() => setActiveTab('addresses')}>
              Addresses ({addresses.length})
            </button>
            <button type="button" className={activeTab === 'orders' ? 'on' : ''} onClick={() => setActiveTab('orders')}>
              My orders ({orders.length})
            </button>
            <button type="button" className={activeTab === 'saved' ? 'on' : ''} onClick={() => setActiveTab('saved')}>
              Saved items ({savedProducts.length})
            </button>
          </nav>

          {activeTab === 'profile' && (
            <div className="acct-grid">
              <div className="panel" style={{ display: 'grid', gap: 16, textAlign: 'center', justifyItems: 'center' }}>
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={fullName || 'Profile'}
                    style={{ width: 92, height: 92, borderRadius: '50%', objectFit: 'cover', border: '1px solid var(--taupe)' }}
                  />
                ) : (
                  <div
                    style={{
                      width: 92,
                      height: 92,
                      borderRadius: '50%',
                      background: 'var(--sand)',
                      border: '1px solid var(--line)',
                      display: 'grid',
                      placeItems: 'center',
                      fontFamily: 'var(--serif)',
                      fontSize: 28,
                    }}
                  >
                    {(fullName || 'C').slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div>
                  <h3 style={{ fontSize: 24 }}>{fullName || 'Celeste Member'}</h3>
                  <p className="sm">{user?.email}</p>
                </div>
                <div className="row" style={{ justifyContent: 'center' }}>
                  <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                    Upload photo
                    <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={handleAvatarChange} />
                  </label>
                  {avatarUrl && (
                    <button type="button" className="btn btn-link" style={{ fontSize: 12 }} onClick={() => setAvatarUrl(null)}>
                      Remove
                    </button>
                  )}
                </div>
                <span className="hint">JPG, PNG, or WebP · max 2 MB</span>
                <div style={{ width: '100%', borderTop: '1px solid var(--line)', paddingTop: 16, display: 'grid', gap: 10 }}>
                  <div className="eyebrow" style={{ marginBottom: 0, textAlign: 'left' }}>Security</div>
                  <button type="button" className="btn btn-outline btn-sm btn-block" onClick={() => setPwOpen(true)}>
                    Change password
                  </button>
                  {user?.role_id === 'ROL-006' && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm btn-block"
                      style={{ color: 'var(--bad)', borderColor: 'var(--bad)' }}
                      onClick={() => {
                        setDeactivateErr('');
                        setDeactivatePw('');
                        setDeactivateOpen(true);
                      }}
                    >
                      Deactivate account
                    </button>
                  )}
                </div>
              </div>

              <form onSubmit={save} className="panel" style={{ display: 'grid', gap: 16 }}>
                <h3 style={{ fontSize: 24 }}>Personal details</h3>
                {msg && <div style={{ color: 'var(--ok)', fontSize: 13 }}>{msg}</div>}
                {err && <div style={{ color: 'var(--bad)', fontSize: 13 }}>{err}</div>}
                <div className="fgrid2">
                  <div className="field full">
                    <label>Full name <span className="req">*</span></label>
                    <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                  </div>
                  <div className="field">
                    <label>Email</label>
                    <input className="input" value={user?.email || ''} readOnly />
                  </div>
                  <div className="field">
                    <label>Contact no.</label>
                    <input className="input" value={contactNo} onChange={(e) => setContactNo(e.target.value)} placeholder="09XX XXX XXXX" />
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                  <button className="btn" type="submit">Save changes</button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'addresses' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 12 }}>
                <p className="sm">Manage your delivery addresses and choose one default address for checkout.</p>
                <button type="button" className="btn btn-sm" onClick={openAddAddress}>
                  + Add address
                </button>
              </div>
              {addresses.length === 0 ? (
                <div className="panel">
                  <p className="sm">No saved delivery addresses yet.</p>
                </div>
              ) : (
                <div className="g2">
                  {addresses.map((addr) => (
                    <div key={addr.address_id} className="panel" style={{ display: 'grid', gap: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <b style={{ fontSize: 15 }}>{addr.full_name}</b>
                        {addr.is_default && <span className="pill p-done">Default</span>}
                      </div>
                      <div className="sm">{addr.contact_no}</div>
                      <div style={{ fontSize: 14 }}>
                        {addr.street_address}, Brgy. {addr.barangay}, {addr.city}, {addr.province} {addr.postal_code || ''}
                      </div>
                      <div className="row" style={{ marginTop: 6, gap: 10 }}>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => openEditAddress(addr)}>
                          Edit
                        </button>
                        {!addr.is_default && (
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => setDefaultAddress(addr.address_id)}>
                            Set default
                          </button>
                        )}
                        <button type="button" className="btn btn-link" style={{ fontSize: 11, color: 'var(--bad)' }} onClick={() => deactivateAddress(addr.address_id)}>
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'orders' && (
            <div className="panel" style={{ display: 'grid', gap: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <div className="eyebrow">Order overview</div>
                  <h3 style={{ fontSize: 24 }}>Active orders ({activeOrdersList.length})</h3>
                  <p className="sm" style={{ marginTop: 2 }}>
                    {pastOrdersCount} past {pastOrdersCount === 1 ? 'order' : 'orders'} in history
                  </p>
                </div>
                <Link href="/orders" className="btn btn-sm">
                  Manage &amp; track all orders →
                </Link>
              </div>

              {activeOrdersList.length === 0 ? (
                <p className="sm">You have no active orders in progress right now.</p>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {activeOrdersList.slice(0, 3).map((ord) => {
                    const pillClass = ord.status === 'Completed' ? 'p-done' : 'p-pending';
                    const stageLabel =
                      ord.status === 'Pending'
                        ? ord.payment_method === 'Cash'
                          ? 'Confirmed · COD'
                          : 'Awaiting Payment'
                        : ord.fulfillment_status === 'Packed'
                        ? 'On the Way'
                        : 'Paid · Preparing';
                    return (
                      <div
                        key={ord.order_id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 10,
                          padding: '12px 14px',
                          background: 'var(--cream)',
                          border: '1px solid var(--line)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                          <b style={{ fontSize: 14 }}>{ord.order_id}</b>
                          <span className={`pill ${pillClass}`} style={{ fontSize: 10, padding: '2px 8px' }}>
                            {stageLabel}
                          </span>
                          <span className="sm" style={{ fontSize: 12 }}>
                            {new Date(ord.created_at).toLocaleDateString()} · {(ord.items || []).reduce((s, it) => s + it.quantity, 0)} items
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                          <span style={{ fontFamily: 'var(--serif)', fontSize: 20 }}>
                            {formatPrice(ord.total_amount)}
                          </span>
                          <Link href="/orders" className="btn btn-link" style={{ fontSize: 11 }}>
                            Track →
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'saved' && (
            savedProducts.length === 0 ? (
              <div className="panel">
                <p className="sm" style={{ marginBottom: 14 }}>No saved items yet.</p>
                <Link href="/" className="btn btn-sm">Explore storefront</Link>
              </div>
            ) : (
              <div className="prod-grid">
                {savedProducts.map((p, idx) => (
                  <div key={p.product_id} className="card">
                    <Link href={`/products/${p.product_id}`} style={{ textDecoration: 'none' }}>
                      {p.image_url ? (
                        <div className="ph" style={{ padding: 0, overflow: 'hidden' }}>
                          <img src={p.image_url} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                        </div>
                      ) : (
                        <div className={`ph ${['', 'b', 'c', 'd'][idx % 4]}`} data-label={p.category} />
                      )}
                    </Link>
                    <Link href={`/products/${p.product_id}`} style={{ textDecoration: 'none' }}>
                      <h4>{p.name}</h4>
                    </Link>
                    <div className="price" style={{ marginBottom: 10 }}>₱{p.price.toFixed(2)}</div>
                    <div className="row" style={{ gap: 8 }}>
                      <Link href={`/products/${p.product_id}`} className="btn btn-sm" style={{ flex: 1 }}>View</Link>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => removeSaved(p.product_id)}>Remove</button>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      </section>

      {addrModalOpen && (
        <div className="overlay open" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) setAddrModalOpen(false); }}>
          <form className="modal" onSubmit={saveAddress}>
            <div className="m-head">
              <h3>{editingAddr ? 'Edit address' : 'Add delivery address'}</h3>
              <button type="button" className="x" onClick={() => setAddrModalOpen(false)} aria-label="Close">✕</button>
            </div>
            <div className="m-body">
              <div className="fgrid2">
                <div className="field full">
                  <label>Full name <span className="req">*</span></label>
                  <input className="input" required value={aName} onChange={(e) => setAName(e.target.value)} />
                </div>
                <div className="field full">
                  <label>Contact no. <span className="req">*</span></label>
                  <input className="input" type="tel" required value={aContact} onChange={(e) => setAContact(e.target.value)} />
                </div>
                <div className="field full">
                  <label>Street address <span className="req">*</span></label>
                  <input className="input" required value={aStreet} onChange={(e) => setAStreet(e.target.value)} />
                </div>
                <div className="field">
                  <label>Barangay <span className="req">*</span></label>
                  <input className="input" required value={aBarangay} onChange={(e) => setABarangay(e.target.value)} />
                </div>
                <div className="field">
                  <label>City <span className="req">*</span></label>
                  <input className="input" required value={aCity} onChange={(e) => setACity(e.target.value)} />
                </div>
                <div className="field">
                  <label>Province <span className="req">*</span></label>
                  <input className="input" required value={aProvince} onChange={(e) => setAProvince(e.target.value)} />
                </div>
                <div className="field">
                  <label>Postal code</label>
                  <input className="input" value={aPostal} onChange={(e) => setAPostal(e.target.value)} />
                </div>
                <div className="field full">
                  <label style={{ display: 'flex', gap: 10, alignItems: 'center', textTransform: 'none', letterSpacing: 0 }}>
                    <input type="checkbox" checked={aDefault} onChange={(e) => setADefault(e.target.checked)} />
                    Set as default address
                  </label>
                </div>
              </div>
            </div>
            <div className="m-foot">
              <button type="button" className="btn btn-outline" onClick={() => setAddrModalOpen(false)}>Cancel</button>
              <button type="submit" className="btn">Save address</button>
            </div>
          </form>
        </div>
      )}

      {pwOpen && (
        <div className="overlay open" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) setPwOpen(false); }}>
          <form className="modal xs" onSubmit={savePassword}>
            <div className="m-head">
              <h3>Change password</h3>
              <button type="button" className="x" onClick={() => setPwOpen(false)} aria-label="Close">✕</button>
            </div>
            <div className="m-body" style={{ display: 'grid', gap: 14 }}>
              {pwErr && <div style={{ color: 'var(--bad)', fontSize: 13 }}>{pwErr}</div>}
              <div className="field">
                <label>New password <span className="req">*</span></label>
                <input className="input" type="password" required minLength={8} placeholder="At least 8 characters" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              </div>
              <div className="field">
                <label>Confirm password <span className="req">*</span></label>
                <input className="input" type="password" required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              </div>
            </div>
            <div className="m-foot">
              <button type="button" className="btn btn-outline" onClick={() => setPwOpen(false)}>Cancel</button>
              <button type="submit" className="btn">Update password</button>
            </div>
          </form>
        </div>
      )}

      {reviewTarget && (
        <div className="overlay open" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) setReviewTarget(null); }}>
          <form className="modal" onSubmit={submitOrderReview}>
            <div className="m-head">
              <h3>Review {reviewTarget.productName}</h3>
              <button type="button" className="x" onClick={() => setReviewTarget(null)} aria-label="Close">✕</button>
            </div>
            <div className="m-body" style={{ display: 'grid', gap: 16 }}>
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
      {deactivateOpen && (
        <div className="overlay open" role="alertdialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) setDeactivateOpen(false); }}>
          <form className="modal compact" onSubmit={handleDeactivateAccount}>
            <div className="m-head">
              <h3>Deactivate account</h3>
              <button type="button" className="x" onClick={() => setDeactivateOpen(false)} aria-label="Close">✕</button>
            </div>
            <div className="m-body" style={{ display: 'grid', gap: 14 }}>
              <p className="sm" style={{ color: 'var(--ink)' }}>
                Your account will be set to <b>Inactive</b>, you will be signed out immediately, and you will no longer be able to sign in.
              </p>
              {deactivateErr && <div style={{ color: 'var(--bad)', fontSize: 13 }}>{deactivateErr}</div>}
              <div className="field">
                <label>Current password <span className="req">*</span></label>
                <input
                  type="password"
                  className="input"
                  required
                  autoFocus
                  placeholder="Enter your password to confirm"
                  value={deactivatePw}
                  onChange={(e) => setDeactivatePw(e.target.value)}
                />
              </div>
            </div>
            <div className="m-foot">
              <button type="button" className="btn btn-outline" onClick={() => setDeactivateOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-danger" disabled={deactivating}>
                {deactivating ? 'Deactivating...' : 'Deactivate my account'}
              </button>
            </div>
          </form>
        </div>
      )}
    </CustomerShell>
  );
}
