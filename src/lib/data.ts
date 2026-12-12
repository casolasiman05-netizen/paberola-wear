import type { SupabaseClient } from '@supabase/supabase-js';
import { getDemoDb, nextPrefixedId, saveDemoDb } from './demo-store';
import { createAdminSupabase, isServerSupabaseConfigured } from './supabase/server';
import type {
  AppUser,
  Branch,
  Customer,
  CustomerAddress,
  InventoryItem,
  Order,
  OrderItem,
  PaymentLog,
  Product,
  PurchaseOrder,
  StockMovement,
  Supplier,
} from './types';

export function getLiveSupabaseAdmin(): SupabaseClient | null {
  if (!isServerSupabaseConfigured()) return null;
  return createAdminSupabase();
}

/**
 * Fetches all rows from a Supabase query by paginating in 1,000-row pages
 * so PostgREST's default 1,000-row limit never truncates multi-year datasets.
 */
async function fetchAllRows<T>(
  buildQuery: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>
): Promise<T[] | null> {
  const pageSize = 1000;
  const all: T[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await buildQuery(offset, offset + pageSize - 1);
    if (error || !data) {
      return offset === 0 ? null : all;
    }
    all.push(...data);
    if (data.length < pageSize) break;
    offset += pageSize;
  }
  return all;
}

/**
 * Computes the next sequential prefixed ID (e.g. CLO-O-0451) from a Supabase table.
 */
export async function nextSupabasePrefixedId(
  admin: SupabaseClient,
  table: string,
  column: string,
  prefix: string,
  pad = 4
): Promise<string> {
  const rows = await fetchAllRows<Record<string, unknown>>(async (from, to) => {
    const res = await admin.from(table).select(column).like(column, `${prefix}%`).range(from, to);
    return { data: (res.data as unknown as Record<string, unknown>[] | null) ?? null, error: res.error };
  });
  let maxNum = 0;
  for (const row of rows || []) {
    const val = String(row[column] || '');
    const rest = val.slice(prefix.length);
    const n = parseInt(rest, 10);
    if (Number.isFinite(n) && n > maxNum) maxNum = n;
  }
  return `${prefix}${String(maxNum + 1).padStart(pad, '0')}`;
}

function normalizeProduct(p: Product): Product {
  return {
    ...p,
    price: Number(p.price || 0),
    reorder_level: Number(p.reorder_level ?? 5),
    sizes: Array.isArray(p.sizes) ? p.sizes : ['XS', 'S', 'M', 'L', 'XL'],
    colors: Array.isArray(p.colors) ? p.colors : [],
    gallery: Array.isArray(p.gallery) ? p.gallery : [],
  };
}

function normalizeInventory(i: InventoryItem): InventoryItem {
  return {
    ...i,
    quantity: Number(i.quantity || 0),
    reserved_qty: Number(i.reserved_qty || 0),
    reorder_level: Number(i.reorder_level ?? 5),
  };
}

function normalizeOrderItem(it: OrderItem): OrderItem {
  return {
    ...it,
    quantity: Number(it.quantity || 0),
    unit_price: Number(it.unit_price || 0),
    line_total: Number(it.line_total || 0),
  };
}

function normalizeOrder(o: Order, items: OrderItem[]): Order {
  return {
    ...o,
    subtotal: Number(o.subtotal || 0),
    shipping_fee: Number(o.shipping_fee || 0),
    total_amount: Number(o.total_amount || 0),
    amount_received: o.amount_received !== null && o.amount_received !== undefined ? Number(o.amount_received) : null,
    change_amount: o.change_amount !== null && o.change_amount !== undefined ? Number(o.change_amount) : null,
    items,
  };
}

function normalizePo(po: PurchaseOrder): PurchaseOrder {
  return {
    ...po,
    quantity: Number(po.quantity || 0),
    unit_cost: Number(po.unit_cost || 0),
    total_cost: Number(po.total_cost || 0),
  };
}

export async function listBranches(): Promise<Branch[]> {
  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const { data } = await admin.from('branches').select('*').eq('org_id', 'ORG-001').order('branch_id');
    if (data) return data as Branch[];
  }
  return getDemoDb().branches;
}

export async function listProducts(includeInactive = false): Promise<Product[]> {
  const admin = getLiveSupabaseAdmin();
  if (admin) {
    let q = admin.from('products').select('*').eq('org_id', 'ORG-001').order('product_id');
    if (!includeInactive) q = q.eq('status', 'Active');
    const { data } = await q;
    if (data) return (data as Product[]).map(normalizeProduct);
  }
  const products = getDemoDb().products;
  return includeInactive ? products : products.filter((p) => p.status === 'Active');
}

export async function listInventory(branchId?: string | null): Promise<InventoryItem[]> {
  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const data = await fetchAllRows<InventoryItem>((from, to) => {
      let q = admin.from('inventory').select('*').eq('org_id', 'ORG-001').order('product_id');
      if (branchId) q = q.eq('branch_id', branchId);
      return q.range(from, to);
    });
    if (data) return data.map(normalizeInventory);
  }
  const inv = getDemoDb().inventory;
  return branchId ? inv.filter((i) => i.branch_id === branchId) : inv;
}

export async function listStockMovements(branchId?: string | null): Promise<StockMovement[]> {
  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const data = await fetchAllRows<StockMovement>((from, to) => {
      let q = admin.from('stock_movements').select('*').eq('org_id', 'ORG-001').order('created_at', { ascending: false });
      if (branchId) q = q.eq('branch_id', branchId);
      return q.range(from, to);
    });
    if (data) {
      return data.map((m) => ({ ...m, quantity_delta: Number(m.quantity_delta || 0) }));
    }
  }
  const mov = getDemoDb().stockMovements;
  const filtered = branchId ? mov.filter((m) => m.branch_id === branchId) : mov;
  return [...filtered].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function listOrders(opts?: { branchId?: string | null; customerId?: string | null }): Promise<Order[]> {
  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const [orders, items] = await Promise.all([
      fetchAllRows<Order>((from, to) => {
        let q = admin.from('orders').select('*').eq('org_id', 'ORG-001').order('created_at', { ascending: false });
        if (opts?.branchId) q = q.eq('branch_id', opts.branchId);
        if (opts?.customerId) q = q.eq('customer_id', opts.customerId);
        return q.range(from, to);
      }),
      fetchAllRows<OrderItem>((from, to) => admin.from('order_items').select('*').range(from, to)),
    ]);
    if (orders) {
      const itemsByOrder = new Map<string, OrderItem[]>();
      for (const raw of items || []) {
        const norm = normalizeOrderItem(raw);
        const list = itemsByOrder.get(norm.order_id) || [];
        list.push(norm);
        itemsByOrder.set(norm.order_id, list);
      }
      return orders.map((o) => normalizeOrder(o, itemsByOrder.get(o.order_id) || []));
    }
  }
  const db = getDemoDb();
  let orders = [...db.orders];
  if (opts?.branchId) orders = orders.filter((o) => o.branch_id === opts.branchId);
  if (opts?.customerId) orders = orders.filter((o) => o.customer_id === opts.customerId);
  return orders
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((o) => ({
      ...o,
      items: db.orderItems.filter((it) => it.order_id === o.order_id),
    }));
}

export async function listPurchaseOrders(opts?: { branchId?: string | null; supplierId?: string | null }): Promise<PurchaseOrder[]> {
  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const data = await fetchAllRows<PurchaseOrder>((from, to) => {
      let q = admin.from('purchase_orders').select('*').eq('org_id', 'ORG-001').order('created_at', { ascending: false });
      if (opts?.branchId) q = q.eq('branch_id', opts.branchId);
      if (opts?.supplierId) q = q.eq('supplier_id', opts.supplierId);
      return q.range(from, to);
    });
    if (data) return data.map(normalizePo);
  }
  let pos = [...getDemoDb().purchaseOrders];
  if (opts?.branchId) pos = pos.filter((p) => p.branch_id === opts.branchId);
  if (opts?.supplierId) pos = pos.filter((p) => p.supplier_id === opts.supplierId);
  return pos.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function listSuppliers(): Promise<Supplier[]> {
  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const { data } = await admin.from('suppliers').select('*').eq('org_id', 'ORG-001').order('supplier_id');
    if (data) return data as Supplier[];
  }
  return getDemoDb().suppliers;
}

export async function listUsers(): Promise<AppUser[]> {
  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const { data } = await admin
      .from('users')
      .select('user_id, org_id, branch_id, role_id, full_name, email, contact_no, avatar_url, must_change_password, status, created_at')
      .eq('org_id', 'ORG-001')
      .neq('role_id', 'ROL-001')
      .order('user_id');
    if (data) return data as AppUser[];
  }
  return getDemoDb().users.map(({ password_hash: _pw, ...u }) => {
    void _pw;
    return u;
  });
}

export async function listPaymentLogs(): Promise<PaymentLog[]> {
  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const data = await fetchAllRows<PaymentLog>((from, to) =>
      admin.from('payment_logs').select('*').eq('org_id', 'ORG-001').order('created_at', { ascending: false }).range(from, to)
    );
    if (data) return data;
  }
  return [...getDemoDb().paymentLogs].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function listCustomers(): Promise<Customer[]> {
  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const data = await fetchAllRows<Customer>((from, to) =>
      admin.from('customers').select('*').eq('org_id', 'ORG-001').order('customer_id').range(from, to)
    );
    if (data) return data;
  }
  return getDemoDb().customers;
}

export async function getCustomerByUserId(userId: string): Promise<Customer | null> {
  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const { data } = await admin.from('customers').select('*').eq('user_id', userId).maybeSingle();
    if (data) return data as Customer;
  }
  return getDemoDb().customers.find((c) => c.user_id === userId) || null;
}

/**
 * Guarantees a customer profile exists for a signed-in user (links by email or auto-creates CLO-CUS-*).
 */
export async function ensureCustomerForUser(user: AppUser): Promise<Customer> {
  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const { data: byUser } = await admin
      .from('customers')
      .select('*')
      .eq('user_id', user.user_id)
      .maybeSingle();
    if (byUser) return byUser as Customer;

    if (user.email) {
      const { data: byEmail } = await admin
        .from('customers')
        .select('*')
        .eq('org_id', 'ORG-001')
        .eq('email', user.email)
        .maybeSingle();
      if (byEmail) {
        const { data: linked } = await admin
          .from('customers')
          .update({ user_id: user.user_id, full_name: user.full_name, status: 'Active' })
          .eq('customer_id', byEmail.customer_id)
          .select('*')
          .single();
        return (linked || byEmail) as Customer;
      }
    }

    const customerId = await nextSupabasePrefixedId(admin, 'customers', 'customer_id', 'CLO-CUS-');
    const created: Customer = {
      customer_id: customerId,
      org_id: 'ORG-001',
      user_id: user.user_id,
      full_name: user.full_name,
      contact_no: user.contact_no || null,
      email: user.email || null,
      status: 'Active',
    };
    const { data: inserted } = await admin.from('customers').insert(created).select('*').single();
    return (inserted || created) as Customer;
  }

  const db = getDemoDb();
  const existing =
    db.customers.find((c) => c.user_id === user.user_id) ||
    db.customers.find((c) => c.email && c.email.toLowerCase() === user.email.toLowerCase());
  if (existing) {
    if (!existing.user_id) {
      existing.user_id = user.user_id;
      saveDemoDb(db);
    }
    return existing;
  }

  const created: Customer = {
    customer_id: nextPrefixedId('CLO-CUS-', db.customers.map((c) => c.customer_id), 1),
    org_id: 'ORG-001',
    user_id: user.user_id,
    full_name: user.full_name,
    contact_no: user.contact_no || null,
    email: user.email || null,
    status: 'Active',
  };
  db.customers.push(created);
  saveDemoDb(db);
  return created;
}

export async function listCustomerAddresses(customerId: string): Promise<CustomerAddress[]> {
  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const { data } = await admin
      .from('customer_addresses')
      .select('*')
      .eq('customer_id', customerId)
      .eq('status', 'Active');
    if (data) return data as CustomerAddress[];
  }
  return getDemoDb().addresses.filter((a) => a.customer_id === customerId && a.status === 'Active');
}
