import type { Metadata } from 'next';
import { getCurrentUser } from '@/lib/auth';
import { listInventory, listProducts } from '@/lib/data';
import { StorefrontClient } from '@/components/StorefrontClient';

export const metadata: Metadata = {
  title: 'Celeste | Storefront',
};

export const dynamic = 'force-dynamic';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  const [user, products, inventory, params] = await Promise.all([
    getCurrentUser(),
    listProducts(false),
    listInventory(),
    searchParams,
  ]);

  const stockByProduct: Record<string, number> = {};
  for (const inv of inventory) {
    const avail = Math.max(0, inv.quantity - inv.reserved_qty);
    stockByProduct[inv.product_id] = (stockByProduct[inv.product_id] || 0) + avail;
  }

  return (
    <StorefrontClient
      initialUser={user}
      initialProducts={products}
      stockByProduct={stockByProduct}
      initialCategory={params.category || 'All'}
      initialQuery={params.q || ''}
    />
  );
}
