import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getCurrentUser } from '@/lib/auth';
import { getRoleLandingPath } from '@/lib/types';
import {
  listBranches,
  listCustomers,
  listInventory,
  listOrders,
  listPaymentLogs,
  listProducts,
  listPurchaseOrders,
  listSuppliers,
  listUsers,
} from '@/lib/data';
import { ManagerPortalClient } from '@/components/ManagerPortalClient';

export const metadata: Metadata = {
  title: 'Celeste | Org Manager Portal',
};

export const dynamic = 'force-dynamic';

export default async function ManagerPortalPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role_id !== 'ROL-002') redirect(getRoleLandingPath(user.role_id));

  const [branches, products, inventory, orders, purchaseOrders, suppliers, users, paymentLogs, customers] =
    await Promise.all([
      listBranches(),
      listProducts(true),
      listInventory(),
      listOrders(),
      listPurchaseOrders(),
      listSuppliers(),
      listUsers(),
      listPaymentLogs(),
      listCustomers(),
    ]);

  return (
    <ManagerPortalClient
      user={user}
      branches={branches}
      products={products}
      inventory={inventory}
      orders={orders}
      purchaseOrders={purchaseOrders}
      suppliers={suppliers}
      users={users}
      paymentLogs={paymentLogs}
      customers={customers}
    />
  );
}
