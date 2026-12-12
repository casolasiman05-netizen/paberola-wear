import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import catalogData from '@/data/products.json';
import type {
  AppUser,
  Branch,
  CartItem,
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
  WishlistItem,
  ProductReview,
} from './types';

export interface DemoDatabase {
  branches: Branch[];
  users: (AppUser & { password_hash: string })[];
  customers: Customer[];
  addresses: CustomerAddress[];
  suppliers: Supplier[];
  products: Product[];
  inventory: InventoryItem[];
  stockMovements: StockMovement[];
  orders: Order[];
  orderItems: OrderItem[];
  purchaseOrders: PurchaseOrder[];
  paymentLogs: PaymentLog[];
  cartItems: CartItem[];
  wishlistItems: WishlistItem[];
  reviews?: ProductReview[];
}

export function hashPassword(password: string): string {
  return crypto.createHash('sha256').update(`celeste:${password}`).digest('hex');
}

const DEFAULT_PW_HASH = hashPassword('Password123!');

function createInitialDb(): DemoDatabase {
  const now = new Date().toISOString();
  const baseProducts: Product[] = catalogData.map((p, idx) => ({
    product_id: p.id,
    org_id: 'ORG-001' as const,
    branch_id: idx % 3 === 0 ? 'BRN-002' : 'BRN-001',
    name: p.name,
    description: p.description,
    category: p.category,
    type: p.type,
    price: p.price,
    reorder_level: p.category === 'Bags' ? 4 : 6,
    sizes: p.category === 'Bags' ? ['One Size'] : ['XS', 'S', 'M', 'L', 'XL'],
    colors: p.colors.map((c) => c.name),
    gallery: p.colors.map((c) => ({
      url: c.image,
      color: c.name,
      hex: c.hex,
      season: c.season,
    })),
    image_url: p.colors[0]?.image || null,
    status: 'Active' as const,
    created_at: now,
  }));

  // Deterministic 3-year historical data (Jan 2024 – Dec 2026) for Dashboard & Analytics
  const histOrders: Order[] = [];
  const histItems: OrderItem[] = [];
  const histLogs: PaymentLog[] = [];
  const histMovements: StockMovement[] = [];
  const histPos: PurchaseOrder[] = [];

  let oSeq = 100;
  let oiSeq = 100;
  let paySeq = 100;
  let movSeq = 100;
  let poSeq = 100;

  for (let mIdx = 0; mIdx < 36; mIdx++) {
    const yr = 2024 + Math.floor(mIdx / 12);
    const mo = mIdx % 12; // 0..11
    const isPeak = mo === 10 || mo === 11;
    const isMidSeason = mo === 2 || mo === 3 || mo === 8 || mo === 9;
    const count = 5 + (yr - 2024) * 2 + (isPeak ? 4 : isMidSeason ? 2 : 0);

    // 1 restock PO per month
    poSeq += 1;
    const poProd = baseProducts[(mIdx * 3) % baseProducts.length];
    const poQty = 15 + ((mIdx * 5) % 20);
    const poCost = Math.round(poProd.price * 0.48);
    const poDate = new Date(Date.UTC(yr, mo, 5, 2, 0, 0)).toISOString();
    histPos.push({
      po_id: `CLO-PO-${String(poSeq).padStart(4, '0')}`,
      org_id: 'ORG-001',
      branch_id: mIdx % 2 === 0 ? 'BRN-001' : 'BRN-002',
      supplier_id: mIdx % 3 === 0 ? 'CLO-SUP-0002' : 'CLO-SUP-0001',
      product_id: poProd.product_id,
      quantity: poQty,
      unit_cost: poCost,
      total_cost: poQty * poCost,
      status: 'Received',
      created_by: 'USR-0002',
      created_at: poDate,
      received_at: new Date(Date.UTC(yr, mo, 8, 6, 0, 0)).toISOString(),
    });

    for (let i = 1; i <= count; i++) {
      oSeq += 1;
      const orderId = `CLO-O-${String(oSeq).padStart(4, '0')}`;
      const maxDay = yr === 2026 && mo === 11 ? 11 : 26;
      const day = 1 + ((i * 5 + mIdx * 3) % maxDay);
      const createdAt = new Date(Date.UTC(yr, mo, day, 2 + (i % 10), (i * 13) % 60, 0)).toISOString();
      const branchId = oSeq % 12 < 7 ? 'BRN-001' : 'BRN-002';
      const channel: 'Online' | 'POS' = oSeq % 9 < 5 ? 'Online' : 'POS';
      const paymentMethod: 'Cash' | 'E-wallet' =
        channel === 'POS' ? (oSeq % 3 === 0 ? 'E-wallet' : 'Cash') : oSeq % 4 === 0 ? 'Cash' : 'E-wallet';
      const provider =
        paymentMethod === 'E-wallet'
          ? (['GCash', 'Maya', 'QR Ph'] as const)[oSeq % 3]
          : null;
      const cancelled = oSeq % 14 === 0;
      const status: 'Completed' | 'Cancelled' = cancelled ? 'Cancelled' : 'Completed';
      const fulfillmentStatus = cancelled ? ('Placed' as const) : ('Delivered' as const);

      const itemCount = 1 + (oSeq % 2);
      let subtotal = 0;

      for (let k = 0; k < itemCount; k++) {
        oiSeq += 1;
        const prod = baseProducts[(oSeq * 3 + k * 5) % baseProducts.length];
        const qty = 1 + ((oSeq + k) % 2);
        const sz = prod.sizes[(oSeq + k) % prod.sizes.length] || 'M';
        const col = prod.colors?.[(oSeq + k) % (prod.colors.length || 1)] || 'Default';
        const lineTotal = prod.price * qty;
        subtotal += lineTotal;

        histItems.push({
          order_item_id: `OI-${String(oiSeq).padStart(4, '0')}`,
          order_id: orderId,
          product_id: prod.product_id,
          product_name: prod.name,
          size: `${sz} · ${col}`,
          quantity: qty,
          unit_price: prod.price,
          line_total: lineTotal,
        });

        if (!cancelled) {
          movSeq += 1;
          histMovements.push({
            movement_id: `MOV-${String(movSeq).padStart(4, '0')}`,
            org_id: 'ORG-001',
            branch_id: branchId,
            product_id: prod.product_id,
            movement_type: 'OUT',
            quantity_delta: -qty,
            reference_id: orderId,
            notes: channel === 'POS' ? 'POS sale' : 'Online order fulfilled',
            created_by: channel === 'POS' ? 'USR-1002' : null,
            created_at: createdAt,
          });
        }
      }

      const shippingFee = channel === 'Online' && subtotal < 1500 ? 120 : 0;
      const totalAmount = subtotal + shippingFee;

      histOrders.push({
        order_id: orderId,
        org_id: 'ORG-001',
        branch_id: branchId,
        customer_id: channel === 'POS' ? 'CLO-CUS-0000' : 'CLO-CUS-0001',
        cashier_user_id: channel === 'POS' ? 'USR-1002' : null,
        channel,
        payment_method: paymentMethod,
        ewallet_provider: provider,
        subtotal,
        shipping_fee: shippingFee,
        total_amount: totalAmount,
        amount_received: channel === 'POS' && paymentMethod === 'Cash' ? totalAmount : null,
        change_amount: channel === 'POS' && paymentMethod === 'Cash' ? 0 : null,
        shipping_address: null,
        fulfillment_status: fulfillmentStatus,
        status,
        paymongo_checkout_id: paymentMethod === 'E-wallet' ? `cs_hist_${orderId}` : null,
        created_at: createdAt,
      });

      paySeq += 1;
      histLogs.push({
        log_id: `PAY-${String(paySeq).padStart(4, '0')}`,
        org_id: 'ORG-001',
        order_id: orderId,
        payment_reference: paymentMethod === 'E-wallet' ? `cs_hist_${orderId}` : `CASH-${orderId}`,
        event_type: cancelled
          ? 'checkout_session.payment.expired'
          : channel === 'POS'
          ? 'pos.cash.completed'
          : 'checkout_session.payment.paid',
        status,
        created_at: createdAt,
      });
    }
  }

  return {
    branches: [
      {
        branch_id: 'BRN-001',
        org_id: 'ORG-001',
        branch_name: 'Talisay (Main) Branch',
        address: 'Talisay City, Negros Occidental',
        status: 'Active',
      },
      {
        branch_id: 'BRN-002',
        org_id: 'ORG-001',
        branch_name: 'Bacolod Branch',
        address: 'Bacolod City, Negros Occidental',
        status: 'Active',
      },
    ],
    users: [
      {
        user_id: 'USR-0002',
        org_id: 'ORG-001',
        branch_id: null,
        role_id: 'ROL-002',
        full_name: 'Cassandra',
        email: 'manager@paberolawear.com',
        contact_no: '09171000002',
        must_change_password: false,
        status: 'Active',
        created_at: now,
        password_hash: DEFAULT_PW_HASH,
      },
      {
        user_id: 'USR-1001',
        org_id: 'ORG-001',
        branch_id: 'BRN-001',
        role_id: 'ROL-003',
        full_name: 'Juan Dela Cruz',
        email: 'staff@paberolawear.com',
        contact_no: '09171001001',
        must_change_password: false,
        status: 'Active',
        created_at: now,
        password_hash: DEFAULT_PW_HASH,
      },
      {
        user_id: 'USR-1002',
        org_id: 'ORG-001',
        branch_id: 'BRN-001',
        role_id: 'ROL-004',
        full_name: 'Ana Reyes',
        email: 'cashier@paberolawear.com',
        contact_no: '09171001002',
        must_change_password: false,
        status: 'Active',
        created_at: now,
        password_hash: DEFAULT_PW_HASH,
      },
      {
        user_id: 'USR-1003',
        org_id: 'ORG-001',
        branch_id: null,
        role_id: 'ROL-005',
        full_name: 'Marco Villanueva',
        email: 'supplier@paberolawear.com',
        contact_no: '09171001003',
        must_change_password: false,
        status: 'Active',
        created_at: now,
        password_hash: DEFAULT_PW_HASH,
      },
      {
        user_id: 'USR-1004',
        org_id: 'ORG-001',
        branch_id: null,
        role_id: 'ROL-006',
        full_name: 'Maria Santos',
        email: 'customer@paberolawear.com',
        contact_no: '09171001004',
        must_change_password: false,
        status: 'Active',
        created_at: now,
        password_hash: DEFAULT_PW_HASH,
      },
    ],
    customers: [
      {
        customer_id: 'CLO-CUS-0000',
        org_id: 'ORG-001',
        user_id: null,
        full_name: 'Walk-in Customer',
        contact_no: null,
        email: null,
        status: 'Active',
      },
      {
        customer_id: 'CLO-CUS-0001',
        org_id: 'ORG-001',
        user_id: 'USR-1004',
        full_name: 'Maria Santos',
        contact_no: '09171001004',
        email: 'customer@paberolawear.com',
        status: 'Active',
      },
    ],
    addresses: [
      {
        address_id: 'ADDR-0001',
        customer_id: 'CLO-CUS-0001',
        full_name: 'Maria Santos',
        contact_no: '09171001004',
        street_address: '14 Mabini St.',
        barangay: 'Zone 4',
        city: 'Talisay City',
        province: 'Negros Occidental',
        postal_code: '6115',
        is_default: true,
        status: 'Active',
      },
    ],
    suppliers: [
      {
        supplier_id: 'CLO-SUP-0001',
        org_id: 'ORG-001',
        user_id: 'USR-1003',
        supplier_name: 'Atelier Manila Textiles',
        contact_info: 'marco@ateliermanila.ph · 09171001003',
        status: 'Active',
      },
      {
        supplier_id: 'CLO-SUP-0002',
        org_id: 'ORG-001',
        user_id: null,
        supplier_name: 'Visayas Woven Co.',
        contact_info: 'orders@visayaswoven.ph · 09185550102',
        status: 'Active',
      },
    ],
    products: baseProducts,
    inventory: catalogData.map((p, idx) => ({
      inventory_id: `INV-${String(idx + 1).padStart(4, '0')}`,
      org_id: 'ORG-001' as const,
      branch_id: idx % 3 === 0 ? 'BRN-002' : 'BRN-001',
      product_id: p.id,
      quantity: idx === 1 || idx === 4 ? 4 : 18 - (idx % 7),
      reserved_qty: idx === 1 || idx === 0 ? 1 : 0,
      reorder_level: p.category === 'Bags' ? 4 : 6,
      updated_at: now,
    })),
    stockMovements: [
      {
        movement_id: 'MOV-0001',
        org_id: 'ORG-001',
        branch_id: 'BRN-001',
        product_id: 'CLO-P-0003',
        movement_type: 'OUT',
        quantity_delta: -1,
        reference_id: 'CLO-O-0002',
        notes: 'POS Cash sale',
        created_by: 'USR-1002',
        created_at: now,
      },
      {
        movement_id: 'MOV-0002',
        org_id: 'ORG-001',
        branch_id: 'BRN-001',
        product_id: 'CLO-P-0002',
        movement_type: 'RESERVE',
        quantity_delta: -1,
        reference_id: 'CLO-O-0003',
        notes: 'Online E-wallet checkout pending payment',
        created_by: 'USR-1004',
        created_at: now,
      },
      ...histMovements,
    ],
    orders: [
      {
        order_id: 'CLO-O-0003',
        org_id: 'ORG-001',
        branch_id: 'BRN-001',
        customer_id: 'CLO-CUS-0001',
        cashier_user_id: null,
        channel: 'Online',
        payment_method: 'E-wallet',
        ewallet_provider: 'GCash',
        subtotal: 2370,
        shipping_fee: 0,
        total_amount: 2370,
        amount_received: null,
        change_amount: null,
        shipping_address: {
          full_name: 'Maria Santos',
          contact_no: '09171001004',
          street_address: '14 Mabini St.',
          barangay: 'Zone 4',
          city: 'Talisay City',
          province: 'Negros Occidental',
          postal_code: '6115',
        },
        fulfillment_status: 'Placed',
        status: 'Pending',
        paymongo_checkout_id: 'cs_demo_0003',
        created_at: now,
      },
      {
        order_id: 'CLO-O-0002',
        org_id: 'ORG-001',
        branch_id: 'BRN-001',
        customer_id: 'CLO-CUS-0000',
        cashier_user_id: 'USR-1002',
        channel: 'POS',
        payment_method: 'Cash',
        ewallet_provider: null,
        subtotal: 1290,
        shipping_fee: 0,
        total_amount: 1290,
        amount_received: 1500,
        change_amount: 210,
        shipping_address: null,
        fulfillment_status: 'Delivered',
        status: 'Completed',
        paymongo_checkout_id: null,
        created_at: new Date(Date.now() - 86400000).toISOString(),
      },
      {
        order_id: 'CLO-O-0001',
        org_id: 'ORG-001',
        branch_id: 'BRN-002',
        customer_id: 'CLO-CUS-0001',
        cashier_user_id: null,
        channel: 'Online',
        payment_method: 'E-wallet',
        ewallet_provider: 'GCash',
        subtotal: 1690,
        shipping_fee: 0,
        total_amount: 1690,
        amount_received: null,
        change_amount: null,
        shipping_address: null,
        fulfillment_status: 'Placed',
        status: 'Cancelled',
        paymongo_checkout_id: null,
        created_at: new Date(Date.now() - 172800000).toISOString(),
      },
      ...histOrders,
    ],
    orderItems: [
      { order_item_id: 'OI-0001', order_id: 'CLO-O-0001', product_id: 'CLO-P-0004', product_name: 'Knit Sweater', size: 'M · Rust', quantity: 1, unit_price: 1690, line_total: 1690 },
      { order_item_id: 'OI-0002', order_id: 'CLO-O-0002', product_id: 'CLO-P-0003', product_name: 'Blouse', size: 'S · Sky Blue', quantity: 1, unit_price: 1290, line_total: 1290 },
      { order_item_id: 'OI-0003', order_id: 'CLO-O-0003', product_id: 'CLO-P-0002', product_name: 'Button-up Shirt', size: 'S · Icy White', quantity: 1, unit_price: 1190, line_total: 1190 },
      { order_item_id: 'OI-0004', order_id: 'CLO-O-0003', product_id: 'CLO-P-0001', product_name: 'Classic T-shirt', size: 'M · Blush Pink', quantity: 2, unit_price: 590, line_total: 1180 },
      ...histItems,
    ],
    purchaseOrders: [
      {
        po_id: 'CLO-PO-0001',
        org_id: 'ORG-001',
        branch_id: 'BRN-001',
        supplier_id: 'CLO-SUP-0001',
        product_id: 'CLO-P-0002',
        quantity: 20,
        unit_cost: 450,
        total_cost: 9000,
        status: 'Ordered',
        created_by: 'USR-0002',
        created_at: now,
        received_at: null,
      },
      {
        po_id: 'CLO-PO-0002',
        org_id: 'ORG-001',
        branch_id: 'BRN-002',
        supplier_id: 'CLO-SUP-0001',
        product_id: 'CLO-P-0005',
        quantity: 15,
        unit_cost: 600,
        total_cost: 9000,
        status: 'Pending',
        created_by: 'USR-0002',
        created_at: now,
        received_at: null,
      },
      ...histPos,
    ],
    paymentLogs: [
      {
        log_id: 'PAY-0001',
        org_id: 'ORG-001',
        order_id: 'CLO-O-0002',
        payment_reference: 'CASH-BRN-001-0002',
        event_type: 'pos.cash.completed',
        status: 'Completed',
        created_at: new Date(Date.now() - 86400000).toISOString(),
      },
      {
        log_id: 'PAY-0002',
        org_id: 'ORG-001',
        order_id: 'CLO-O-0003',
        payment_reference: 'cs_demo_0003',
        event_type: 'checkout_session.created',
        status: 'Pending',
        created_at: now,
      },
      ...histLogs,
    ],
    cartItems: [],
    wishlistItems: [],
    reviews: [
      {
        review_id: 'REV-0001',
        product_id: 'CLO-P-0001',
        order_id: null,
        user_id: 'USR-1004',
        author_name: 'Sophia L.',
        rating: 5,
        comment: 'Soft breathable cotton tee and true to size.',
        status: 'Active',
        created_at: now,
      },
      {
        review_id: 'REV-0002',
        product_id: 'CLO-P-0002',
        order_id: null,
        user_id: 'USR-1004',
        author_name: 'Jessica M.',
        rating: 5,
        comment: 'Crisp cotton poplin with a clean tailored collar.',
        status: 'Active',
        created_at: now,
      },
    ],
  };
}

const DB_FILE = path.join(process.cwd(), '.next', 'celeste-demo-db.json');

declare global {
  var __celesteDemoDb: DemoDatabase | undefined;
}

export function getDemoDb(): DemoDatabase {
  if (globalThis.__celesteDemoDb) {
    return globalThis.__celesteDemoDb;
  }
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      globalThis.__celesteDemoDb = JSON.parse(raw) as DemoDatabase;
      return globalThis.__celesteDemoDb;
    }
  } catch {
    // Fallback to initial seed
  }
  globalThis.__celesteDemoDb = createInitialDb();
  saveDemoDb(globalThis.__celesteDemoDb);
  return globalThis.__celesteDemoDb;
}

export function saveDemoDb(db: DemoDatabase): void {
  globalThis.__celesteDemoDb = db;
  try {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
  } catch {
    // Read-only filesystem in serverless: in-memory singleton still works
  }
}

export function nextPrefixedId(prefix: string, existingIds: string[], startAt = 1): string {
  let max = startAt - 1;
  for (const id of existingIds) {
    if (id.startsWith(prefix)) {
      const num = parseInt(id.slice(prefix.length), 10);
      if (!Number.isNaN(num) && num > max) max = num;
    }
  }
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
}
