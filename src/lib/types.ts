export type RoleId = 'ROL-002' | 'ROL-003' | 'ROL-004' | 'ROL-005' | 'ROL-006';
export type RecordStatus = 'Active' | 'Inactive';
export type OrderStatus = 'Pending' | 'Completed' | 'Cancelled';
export type POStatus = 'Draft' | 'Pending' | 'Approved' | 'Ordered' | 'Received';
export type PaymentMethod = 'Cash' | 'E-wallet';
export type EWalletProvider = 'GCash' | 'Maya' | 'QR Ph';
export type OrderChannel = 'Online' | 'POS';
export type FulfillmentStatus = 'Placed' | 'Confirmed' | 'Packed' | 'Delivered';

export interface Branch {
  branch_id: string;
  org_id: 'ORG-001';
  branch_name: string;
  address: string;
  status: RecordStatus;
}

export interface AppUser {
  user_id: string;
  org_id: 'ORG-001';
  branch_id: string | null;
  role_id: RoleId;
  full_name: string;
  email: string;
  contact_no?: string | null;
  avatar_url?: string | null;
  must_change_password: boolean;
  status: RecordStatus;
  created_at: string;
}

export interface Customer {
  customer_id: string;
  org_id: 'ORG-001';
  user_id: string | null;
  full_name: string;
  contact_no: string | null;
  email: string | null;
  status: RecordStatus;
}

export interface CustomerAddress {
  address_id: string;
  customer_id: string;
  full_name: string;
  contact_no: string;
  street_address: string;
  barangay: string;
  city: string;
  province: string;
  postal_code: string | null;
  is_default: boolean;
  status: RecordStatus;
}

export interface Supplier {
  supplier_id: string;
  org_id: 'ORG-001';
  user_id: string | null;
  supplier_name: string;
  contact_info: string | null;
  status: RecordStatus;
}

export interface ProductImage {
  url: string;
  color?: string;
  hex?: string;
  season?: string;
}

export interface Product {
  product_id: string;
  org_id: 'ORG-001';
  branch_id: string | null;
  name: string;
  description: string | null;
  category: string;
  type?: string;
  price: number;
  reorder_level: number;
  sizes: string[];
  colors?: string[];
  gallery?: ProductImage[];
  image_url: string | null;
  status: RecordStatus;
  created_at: string;
}

export interface InventoryItem {
  inventory_id: string;
  org_id: 'ORG-001';
  branch_id: string;
  product_id: string;
  quantity: number;
  reserved_qty: number;
  reorder_level: number;
  updated_at: string;
}

export interface StockMovement {
  movement_id: string;
  org_id: 'ORG-001';
  branch_id: string;
  product_id: string;
  movement_type: 'IN' | 'OUT' | 'ADJUSTMENT' | 'RESERVE' | 'RELEASE';
  quantity_delta: number;
  reference_id: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface OrderItem {
  order_item_id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  size: string | null;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface Order {
  order_id: string;
  org_id: 'ORG-001';
  branch_id: string;
  customer_id: string;
  cashier_user_id: string | null;
  channel: OrderChannel;
  payment_method: PaymentMethod;
  ewallet_provider: EWalletProvider | null;
  subtotal: number;
  shipping_fee: number;
  total_amount: number;
  amount_received: number | null;
  change_amount: number | null;
  shipping_address: Record<string, string> | null;
  fulfillment_status: FulfillmentStatus;
  status: OrderStatus;
  paymongo_checkout_id: string | null;
  created_at: string;
  items?: OrderItem[];
}

export interface PurchaseOrder {
  po_id: string;
  org_id: 'ORG-001';
  branch_id: string;
  supplier_id: string;
  product_id: string;
  quantity: number;
  unit_cost: number;
  total_cost: number;
  status: POStatus;
  created_by: string | null;
  created_at: string;
  received_at: string | null;
}

export interface PaymentLog {
  log_id: string;
  org_id: 'ORG-001';
  order_id: string;
  payment_reference: string;
  event_type: string;
  status: string;
  created_at: string;
}

export interface CartItem {
  cart_item_id: string;
  user_id: string;
  product_id: string;
  size: string;
  quantity: number;
  status: RecordStatus;
}

export interface WishlistItem {
  wishlist_id: string;
  user_id: string;
  product_id: string;
  status: RecordStatus;
}

export interface ProductReview {
  review_id: string;
  product_id: string;
  order_id?: string | null;
  user_id: string;
  author_name: string;
  rating: number;
  comment: string;
  status: RecordStatus;
  created_at: string;
}

export const ROLE_LABELS: Record<RoleId, string> = {
  'ROL-002': 'Org Manager',
  'ROL-003': 'Staff',
  'ROL-004': 'Cashier',
  'ROL-005': 'Supplier',
  'ROL-006': 'Customer',
};

export function getRoleLandingPath(roleId: RoleId): string {
  switch (roleId) {
    case 'ROL-002':
      return '/portal/manager';
    case 'ROL-003':
      return '/portal/staff';
    case 'ROL-004':
      return '/portal/cashier';
    case 'ROL-005':
      return '/portal/supplier';
    case 'ROL-006':
    default:
      return '/';
  }
}
