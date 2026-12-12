import { redirect } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import type { Metadata } from 'next';
import { getCurrentUser } from '@/lib/auth';
import { getDemoDb } from '@/lib/demo-store';
import { formatPrice } from '@/lib/format';
import { CustomerShell } from '@/components/CustomerShell';

export const metadata: Metadata = {
  title: 'Celeste | Your Bag',
};

export const dynamic = 'force-dynamic';

export default async function BagPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const db = getDemoDb();
  const cartItems = db.cartItems
    .filter((c) => c.user_id === user.user_id && c.status === 'Active')
    .map((c) => ({ ...c, product: db.products.find((p) => p.product_id === c.product_id) }))
    .filter((c) => c.product && c.product.status === 'Active');

  const subtotal = cartItems.reduce((s, it) => s + (it.product?.price || 0) * it.quantity, 0);

  return (
    <CustomerShell user={user} cartItems={cartItems}>
      <section className="block">
        <div className="wrap">
          <div className="eyebrow">Shopping bag</div>
          <h1 style={{ fontSize: 38, marginBottom: 24 }}>Your bag</h1>
          {cartItems.length === 0 ? (
            <div className="panel">
              <p className="sm" style={{ marginBottom: 16 }}>Your bag is currently empty.</p>
              <Link href="/" className="btn">Continue shopping</Link>
            </div>
          ) : (
            <div className="g2" style={{ gridTemplateColumns: '1.5fr 1fr', alignItems: 'start' }}>
              <div className="panel">
                {cartItems.map((it) => (
                  <div key={it.cart_item_id} className="order">
                    {it.product?.image_url ? (
                      <div className="ph" style={{ padding: 0, overflow: 'hidden', position: 'relative' }}>
                        <Image
                          src={it.product.image_url}
                          alt={it.product.name}
                          fill
                          sizes="90px"
                          unoptimized={it.product.image_url.startsWith('data:')}
                          style={{ objectFit: 'cover' }}
                        />
                      </div>
                    ) : (
                      <div className="ph b" data-label="" />
                    )}
                    <div>
                      <b style={{ fontWeight: 500 }}>{it.product?.name}</b>
                      <p className="sm">Size {it.size} · Qty {it.quantity}</p>
                    </div>
                    <div style={{ fontFamily: 'var(--serif)', fontSize: 22 }}>
                      {formatPrice((it.product?.price || 0) * it.quantity)}
                    </div>
                  </div>
                ))}
              </div>
              <div className="sum">
                <h3 style={{ fontSize: 26, marginBottom: 12 }}>Summary</h3>
                <div className="ln"><span>Subtotal</span><span>{formatPrice(subtotal)}</span></div>
                <div className="ln"><span>Shipping</span><span>{subtotal >= 1500 ? 'Free' : formatPrice(120)}</span></div>
                <div className="ln tot"><span>Total</span><span>{formatPrice(subtotal + (subtotal >= 1500 ? 0 : 120))}</span></div>
                <Link href="/checkout" className="btn btn-block" style={{ marginTop: 18 }}>
                  Proceed to checkout
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>
    </CustomerShell>
  );
}
