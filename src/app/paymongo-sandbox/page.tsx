'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CustomerThemeButton, useCustomerTheme } from '@/components/CustomerThemeToggle';
import { formatPrice } from '@/lib/format';

function SandboxInner() {
  const router = useRouter();
  const [theme, toggleTheme] = useCustomerTheme();
  const params = useSearchParams();
  const orderId = params.get('orderId') || '';
  const ref = params.get('ref') || '';
  const provider = params.get('provider') || 'GCash';
  const amount = params.get('amount') || '0';
  const fromPos = params.get('pos') === '1';
  const [busy, setBusy] = useState(false);

  async function triggerWebhook(eventType: 'checkout_session.payment.paid' | 'checkout_session.payment.expired') {
    setBusy(true);
    try {
      await fetch('/api/webhooks/paymongo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: {
            attributes: {
              type: eventType,
              data: {
                id: ref,
                attributes: { reference_number: orderId },
              },
            },
          },
        }),
      });
      router.push(fromPos ? '/portal/cashier' : `/orders/confirmation?orderId=${encodeURIComponent(orderId)}`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={theme === 'dark' ? 'cust-root dark' : 'cust-root'}>
      <header className="site">
        <div className="wrap">
          <Link className="logo" href="/">
            CELESTE
            <small>BY PABEROLA</small>
          </Link>
          <div className="icons">
            <CustomerThemeButton theme={theme} onToggle={toggleTheme} />
          </div>
        </div>
      </header>
      <section className="block" style={{ paddingTop: 44, paddingBottom: 64 }}>
        <div className="wrap" style={{ maxWidth: 520 }}>
          <div className="panel" style={{ display: 'grid', gap: 18, padding: 30 }}>
            <div
              style={{
                padding: '9px 14px',
                background: 'var(--sand)',
                border: '1px solid var(--taupe)',
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: '0.1em',
                textAlign: 'center',
              }}
            >
              DEMO / TEST MODE – NO REAL PAYMENT
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <div className="eyebrow" style={{ marginBottom: 4 }}>PayMongo E-wallet Checkout</div>
                <h1 style={{ fontSize: 32 }}>Celeste · {provider}</h1>
              </div>
              <span className="pill p-pending">{provider}</span>
            </div>

            <div
              style={{
                background: 'var(--cream)',
                border: '1px solid var(--line)',
                padding: '14px 16px',
                display: 'grid',
                gap: 8,
                fontSize: 13,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                <span className="sm">Order ID</span>
                <b>{orderId || '—'}</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                <span className="sm">Session Reference</span>
                <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{ref || '—'}</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  paddingTop: 8,
                  marginTop: 4,
                  borderTop: '1px solid var(--line)',
                }}
              >
                <span className="sm">Amount Due</span>
                <span style={{ fontFamily: 'var(--serif)', fontSize: 28, fontWeight: 500 }}>
                  {formatPrice(Number(amount))}
                </span>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <button
                className="btn"
                style={{ width: '100%' }}
                disabled={busy}
                onClick={() => triggerWebhook('checkout_session.payment.paid')}
              >
                {busy ? 'Processing...' : `Pay via ${provider}`}
              </button>
              <button
                className="btn btn-danger"
                style={{ width: '100%' }}
                disabled={busy}
                onClick={() => triggerWebhook('checkout_session.payment.expired')}
              >
                Simulate Expired
              </button>
            </div>

            {!fromPos && (
              <div style={{ textAlign: 'center', paddingTop: 4 }}>
                <Link href="/orders" className="btn btn-link" style={{ fontSize: 11 }}>
                  ← Return to My Orders
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

export default function PayMongoSandboxPage() {
  return (
    <Suspense fallback={null}>
      <SandboxInner />
    </Suspense>
  );
}
