import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { ensureCustomerForUser, listOrders } from '@/lib/data';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  if (user.role_id === 'ROL-002') {
    return NextResponse.json({ orders: await listOrders() });
  }
  if (user.role_id === 'ROL-003' || user.role_id === 'ROL-004') {
    return NextResponse.json({ orders: await listOrders({ branchId: user.branch_id }) });
  }
  if (user.role_id === 'ROL-006') {
    const cust = await ensureCustomerForUser(user);
    return NextResponse.json({ orders: await listOrders({ customerId: cust.customer_id }) });
  }

  return NextResponse.json({ orders: [] });
}
