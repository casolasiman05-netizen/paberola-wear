'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { AppUser, CustomerAddress, EWalletProvider } from '@/lib/types';
import { CustomerShell, type HydratedCartItem } from '@/components/CustomerShell';
import { formatPrice } from '@/lib/format';

const EWALLET_PROVIDERS: EWalletProvider[] = ['GCash', 'Maya', 'QR Ph'];

export default function CheckoutPage() {
  const router = useRouter();
  const [user, setUser] = useState<AppUser | null>(null);
  const [cartItems, setCartItems] = useState<HydratedCartItem[]>([]);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [selectedAddrId, setSelectedAddrId] = useState<string>('new');
  const [paymentMode, setPaymentMode] = useState<'COD' | 'Pickup' | 'E-wallet'>('COD');
  const [pickupBranchId, setPickupBranchId] = useState<'BRN-001' | 'BRN-002'>('BRN-001');
  const [provider, setProvider] = useState<EWalletProvider>('GCash');

  const [fullName, setFullName] = useState('');
  const [contactNo, setContactNo] = useState('');
  const [street, setStreet] = useState('');
  const [barangay, setBarangay] = useState('');
  const [city, setCity] = useState('Talisay City');
  const [province, setProvince] = useState('Negros Occidental');
  const [postalCode, setPostalCode] = useState('6115');
  const [saveDefault, setSaveDefault] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    const sessRes = await fetch('/api/auth/session');
    const sess = await sessRes.json();
    if (!sess.user) {
      router.push('/login');
      return;
    }
    setUser(sess.user);
    setFullName(sess.user.full_name || '');
    setContactNo(sess.user.contact_no || '');

    const [cartRes, addrRes] = await Promise.all([fetch('/api/cart'), fetch('/api/addresses')]);
    if (cartRes.ok) {
      const c = await cartRes.json();
      setCartItems(c.items || []);
    }
    if (addrRes.ok) {
      const a = await addrRes.json();
      const list = (a.addresses || []) as CustomerAddress[];
      setAddresses(list);
      if (list.length > 0) {
        const def = list.find((x) => x.is_default) || list[0];
        setSelectedAddrId(def.address_id);
      }
    }
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const sessRes = await fetch('/api/auth/session');
      const sess = await sessRes.json();
      if (cancelled) return;
      if (!sess.user) {
        router.push('/login');
        return;
      }
      setUser(sess.user);
      setFullName(sess.user.full_name || '');
      setContactNo(sess.user.contact_no || '');

      const [cartRes, addrRes] = await Promise.all([fetch('/api/cart'), fetch('/api/addresses')]);
      if (cancelled) return;
      if (cartRes.ok) {
        const c = await cartRes.json();
        setCartItems(c.items || []);
      }
      if (addrRes.ok) {
        const a = await addrRes.json();
        const list = (a.addresses || []) as CustomerAddress[];
        setAddresses(list);
        if (list.length > 0) {
          const def = list.find((x) => x.is_default) || list[0];
          setSelectedAddrId(def.address_id);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const subtotal = cartItems.reduce((s, it) => s + (it.product?.price || 0) * it.quantity, 0);
  const shipping = paymentMode === 'Pickup' || subtotal >= 1500 || subtotal === 0 ? 0 : 120;
  const total = subtotal + shipping;

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      let shippingAddress: Record<string, string>;
      if (paymentMode === 'Pickup') {
        shippingAddress = {
          full_name: fullName || user?.full_name || 'Customer',
          contact_no: contactNo || user?.contact_no || '—',
          street_address: pickupBranchId === 'BRN-002' ? 'Store Pickup · Bacolod Branch' : 'Store Pickup · Talisay (Main) Branch',
          barangay: pickupBranchId === 'BRN-002' ? 'Bacolod City' : 'Talisay City',
          city: pickupBranchId === 'BRN-002' ? 'Bacolod City' : 'Talisay City',
          province: 'Negros Occidental',
          postal_code: pickupBranchId === 'BRN-002' ? '6100' : '6115',
        };
      } else if (selectedAddrId !== 'new') {
        const chosen = addresses.find((a) => a.address_id === selectedAddrId)!;
        shippingAddress = {
          full_name: chosen.full_name,
          contact_no: chosen.contact_no,
          street_address: chosen.street_address,
          barangay: chosen.barangay,
          city: chosen.city,
          province: chosen.province,
          postal_code: chosen.postal_code || '',
        };
      } else {
        if (!fullName || !contactNo || !street || !barangay || !city || !province) {
          setError('Please complete all required delivery address fields.');
          return;
        }
        shippingAddress = {
          full_name: fullName,
          contact_no: contactNo,
          street_address: street,
          barangay,
          city,
          province,
          postal_code: postalCode,
        };
        await fetch('/api/addresses', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...shippingAddress, is_default: saveDefault }),
        });
      }

      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payment_method: paymentMode === 'E-wallet' ? 'E-wallet' : 'Cash',
          fulfillment_type: paymentMode === 'Pickup' ? 'Pickup' : 'Delivery',
          pickup_branch_id: paymentMode === 'Pickup' ? pickupBranchId : undefined,
          ewallet_provider: paymentMode === 'E-wallet' ? provider : undefined,
          shipping_address: shippingAddress,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Checkout failed.');
        return;
      }
      router.push(data.checkout_url);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <CustomerShell user={user} cartItems={cartItems} onRefreshCart={loadData}>
      <section className="block">
        <div className="wrap">
          <div className="eyebrow">Customer checkout</div>
          <h1 style={{ fontSize: 38, marginBottom: 18 }}>Checkout</h1>

          {error && (
            <div style={{ padding: '12px 16px', border: '1px solid var(--bad)', color: 'var(--bad)', marginBottom: 18 }}>
              {error}
            </div>
          )}

          <form onSubmit={handlePlaceOrder} className="g2" style={{ gridTemplateColumns: '1.4fr 1fr', alignItems: 'start' }}>
            <div className="panel">
              <h3 style={{ fontSize: 26, marginBottom: 16 }}>Delivery address</h3>

              {addresses.length > 0 && (
                <div style={{ display: 'grid', gap: 10, marginBottom: 18 }}>
                  {addresses.map((addr) => (
                    <label key={addr.address_id} className="opt">
                      <input
                        type="radio"
                        name="addr"
                        checked={selectedAddrId === addr.address_id}
                        onChange={() => setSelectedAddrId(addr.address_id)}
                      />
                      <div>
                        <b>{addr.full_name}</b> · {addr.contact_no}
                        <div className="sm">
                          {addr.street_address}, Brgy. {addr.barangay}, {addr.city}, {addr.province}
                        </div>
                      </div>
                      {addr.is_default && <span>Default</span>}
                    </label>
                  ))}
                  <label className="opt">
                    <input
                      type="radio"
                      name="addr"
                      checked={selectedAddrId === 'new'}
                      onChange={() => setSelectedAddrId('new')}
                    />
                    <b>Use a new delivery address</b>
                  </label>
                </div>
              )}

              {selectedAddrId === 'new' && (
                <div className="fgrid2">
                  <div className="field full">
                    <label>Full name <span className="req">*</span></label>
                    <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                  </div>
                  <div className="field">
                    <label>Contact no. <span className="req">*</span></label>
                    <input className="input" type="tel" value={contactNo} onChange={(e) => setContactNo(e.target.value)} required />
                  </div>
                  <div className="field">
                    <label>Email</label>
                    <input className="input" value={user?.email || ''} readOnly />
                  </div>
                  <div className="field full">
                    <label>Street address <span className="req">*</span></label>
                    <input className="input" placeholder="House no., street" value={street} onChange={(e) => setStreet(e.target.value)} required />
                  </div>
                  <div className="field">
                    <label>Barangay <span className="req">*</span></label>
                    <input className="input" value={barangay} onChange={(e) => setBarangay(e.target.value)} required />
                  </div>
                  <div className="field">
                    <label>City <span className="req">*</span></label>
                    <input className="input" value={city} onChange={(e) => setCity(e.target.value)} required />
                  </div>
                  <div className="field">
                    <label>Province <span className="req">*</span></label>
                    <input className="input" value={province} onChange={(e) => setProvince(e.target.value)} required />
                  </div>
                  <div className="field">
                    <label>Postal code</label>
                    <input className="input" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} />
                  </div>
                  <div className="field full">
                    <label style={{ display: 'flex', gap: 10, alignItems: 'center', textTransform: 'none', letterSpacing: 0 }}>
                      <input type="checkbox" checked={saveDefault} onChange={(e) => setSaveDefault(e.target.checked)} />
                      Save as default address
                    </label>
                  </div>
                </div>
              )}

              <h3 style={{ fontSize: 26, margin: '28px 0 14px' }}>Payment mode</h3>
              <div style={{ display: 'grid', gap: 10 }}>
                <label className="opt">
                  <input
                    type="radio"
                    name="paymode"
                    checked={paymentMode === 'COD'}
                    onChange={() => setPaymentMode('COD')}
                  />
                  <b>Cash on Delivery (COD)</b>
                  <span>Pay upon delivery</span>
                </label>
                <label className="opt">
                  <input
                    type="radio"
                    name="paymode"
                    checked={paymentMode === 'Pickup'}
                    onChange={() => setPaymentMode('Pickup')}
                  />
                  <b>Cash on Pickup</b>
                  <span>Pay at branch · Free shipping</span>
                </label>
                {paymentMode === 'Pickup' && (
                  <div style={{ padding: '12px 14px', border: '1px solid var(--line)', background: 'var(--sand)', display: 'grid', gap: 8 }}>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Select pickup branch</label>
                    <select
                      className="input"
                      value={pickupBranchId}
                      onChange={(e) => setPickupBranchId(e.target.value as 'BRN-001' | 'BRN-002')}
                    >
                      <option value="BRN-001">Talisay (Main) Branch · Talisay City</option>
                      <option value="BRN-002">Bacolod Branch · Bacolod City</option>
                    </select>
                  </div>
                )}
                {EWALLET_PROVIDERS.map((p) => (
                  <label key={p} className="opt">
                    <input
                      type="radio"
                      name="paymode"
                      checked={paymentMode === 'E-wallet' && provider === p}
                      onChange={() => {
                        setPaymentMode('E-wallet');
                        setProvider(p);
                      }}
                    />
                    <b>{p} (E-wallet)</b>
                    <span>Reference auto-generated</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="sum">
              <h3 style={{ fontSize: 26, marginBottom: 12 }}>Order summary</h3>
              {cartItems.map((it) => (
                <div key={it.cart_item_id} className="ln">
                  <span>{it.product?.name} ({it.size}) × {it.quantity}</span>
                  <span>{formatPrice((it.product?.price || 0) * it.quantity)}</span>
                </div>
              ))}
              <div className="ln">
                <span>Shipping</span>
                <span>{shipping === 0 ? 'Free' : formatPrice(shipping)}</span>
              </div>
              <div className="ln tot">
                <span>Total</span>
                <span>{formatPrice(total)}</span>
              </div>
              <button
                className="btn btn-block"
                type="submit"
                style={{ marginTop: 18 }}
                disabled={submitting || cartItems.length === 0}
              >
                {submitting ? 'Placing order...' : 'Place order'}
              </button>
              <p className="sm" style={{ marginTop: 10, textAlign: 'center' }}>
                {paymentMode === 'COD'
                  ? 'Pay in cash when your order arrives.'
                  : paymentMode === 'Pickup'
                  ? 'Pay in cash when picking up your order in store.'
                  : `Order will be placed for ${provider} verification and preparation.`}
              </p>
            </div>
          </form>
        </div>
      </section>
    </CustomerShell>
  );
}
