import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getCurrentUser } from '@/lib/auth';
import { listProducts } from '@/lib/data';
import { getDemoDb } from '@/lib/demo-store';
import { SavedItemsClient } from '@/components/SavedItemsClient';

export const metadata: Metadata = {
  title: 'Celeste | Saved Items',
};

export const dynamic = 'force-dynamic';

export default async function SavedPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const products = await listProducts(false);
  const db = getDemoDb();
  const savedIds = db.wishlistItems
    .filter((w) => w.user_id === user.user_id && w.status === 'Active')
    .map((w) => w.product_id);

  return <SavedItemsClient user={user} allProducts={products} initialSavedIds={savedIds} />;
}
