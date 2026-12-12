import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getCurrentUser } from '@/lib/auth';
import { getRoleLandingPath } from '@/lib/types';
import { listProducts, listPurchaseOrders, listSuppliers } from '@/lib/data';
import { SupplierPortalClient } from '@/components/SupplierPortalClient';

export const metadata: Metadata = {
  title: 'Celeste | Supplier Portal',
};

export const dynamic = 'force-dynamic';

export default async function SupplierPortalPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role_id !== 'ROL-005') redirect(getRoleLandingPath(user.role_id));

  const [suppliers, products] = await Promise.all([listSuppliers(), listProducts(true)]);
  const supplier = suppliers.find((s) => s.user_id === user.user_id) || null;
  const purchaseOrders = supplier
    ? await listPurchaseOrders({ supplierId: supplier.supplier_id })
    : [];

  return (
    <SupplierPortalClient
      user={user}
      supplier={supplier}
      purchaseOrders={purchaseOrders}
      products={products}
    />
  );
}
