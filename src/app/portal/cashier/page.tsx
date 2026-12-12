import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getCurrentUser } from '@/lib/auth';
import { getRoleLandingPath } from '@/lib/types';
import { listInventory, listOrders, listProducts } from '@/lib/data';
import { CashierPortalClient } from '@/components/CashierPortalClient';

export const metadata: Metadata = {
  title: 'Celeste | Cashier POS',
};

export const dynamic = 'force-dynamic';

export default async function CashierPortalPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role_id !== 'ROL-004') redirect(getRoleLandingPath(user.role_id));

  const branchId = user.branch_id || 'BRN-001';
  const [products, inventory, orders] = await Promise.all([
    listProducts(false),
    listInventory(branchId),
    listOrders({ branchId }),
  ]);

  return (
    <CashierPortalClient
      user={user}
      products={products}
      inventory={inventory}
      orders={orders}
    />
  );
}
