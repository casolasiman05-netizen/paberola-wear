import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getCurrentUser } from '@/lib/auth';
import { getRoleLandingPath } from '@/lib/types';
import { listCustomers, listInventory, listOrders, listPaymentLogs, listProducts, listPurchaseOrders, listStockMovements } from '@/lib/data';
import { StaffPortalClient } from '@/components/StaffPortalClient';

export const metadata: Metadata = {
  title: 'Celeste | Staff Portal',
};

export const dynamic = 'force-dynamic';

export default async function StaffPortalPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role_id !== 'ROL-003') redirect(getRoleLandingPath(user.role_id));

  const branchId = user.branch_id || 'BRN-001';
  const [products, inventory, movements, purchaseOrders, orders, allLogs, allCustomers] = await Promise.all([
    listProducts(false),
    listInventory(branchId),
    listStockMovements(branchId),
    listPurchaseOrders({ branchId }),
    listOrders({ branchId }),
    listPaymentLogs(),
    listCustomers(),
  ]);

  const branchOrderIds = new Set(orders.map((o) => o.order_id));
  const paymentLogs = allLogs.filter((l) => branchOrderIds.has(l.order_id));
  const onlineOrders = orders.filter((o) => o.channel === 'Online');
  const onlineCustomerIds = new Set(onlineOrders.map((o) => o.customer_id));
  const customers = allCustomers.filter((c) => onlineCustomerIds.has(c.customer_id));

  return (
    <StaffPortalClient
      user={user}
      products={products}
      inventory={inventory}
      movements={movements}
      purchaseOrders={purchaseOrders}
      onlineOrders={onlineOrders}
      customers={customers}
      paymentLogs={paymentLogs}
    />
  );
}
