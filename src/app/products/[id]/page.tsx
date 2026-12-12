import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { getCustomerByUserId, listInventory, listOrders, listProducts } from '@/lib/data';
import { ProductDetailClient } from '@/components/ProductDetailClient';

export const metadata: Metadata = {
  title: 'Celeste | Product Details',
};

export const dynamic = 'force-dynamic';

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, user, products, inventory] = await Promise.all([
    params,
    getCurrentUser(),
    listProducts(false),
    listInventory(),
  ]);

  const product = products.find((p) => p.product_id === id);
  if (!product) notFound();

  const availableStock = inventory
    .filter((i) => i.product_id === product.product_id)
    .reduce((sum, i) => sum + Math.max(0, i.quantity - i.reserved_qty), 0);

  let eligibleOrderId: string | null = null;
  if (user) {
    const customer = await getCustomerByUserId(user.user_id);
    if (customer) {
      const custOrders = await listOrders({ customerId: customer.customer_id });
      const match = custOrders.find(
        (o) =>
          o.status === 'Completed' &&
          (o.items || []).some((it) => it.product_id === product.product_id)
      );
      eligibleOrderId = match?.order_id || null;
    }
  }

  const currentSeason = product.gallery?.[0]?.season || '';
  const relatedProducts = products
    .filter((p) => p.product_id !== product.product_id)
    .sort((a, b) => {
      const aScore =
        (a.category === product.category ? 2 : 0) +
        (currentSeason && a.gallery?.[0]?.season === currentSeason ? 1 : 0);
      const bScore =
        (b.category === product.category ? 2 : 0) +
        (currentSeason && b.gallery?.[0]?.season === currentSeason ? 1 : 0);
      return bScore - aScore;
    })
    .slice(0, 4);

  return (
    <ProductDetailClient
      user={user}
      product={product}
      availableStock={availableStock}
      eligibleOrderId={eligibleOrderId}
      relatedProducts={relatedProducts}
    />
  );
}
