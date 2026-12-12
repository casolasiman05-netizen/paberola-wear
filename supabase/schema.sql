-- Celeste (PABEROLA Wear · ORG-001) Supabase PostgreSQL Schema
-- Strict compliance with PABEROLA Master System & Cross-Organization Reporting Guidelines
-- No hard DELETEs anywhere; use status = 'Inactive'.
-- No ROL-001 / USR-0001 / /api/integration/* inside ORG-001.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Core Organization & Branch Tables
CREATE TABLE IF NOT EXISTS public.organizations (
  org_id TEXT PRIMARY KEY,
  org_name TEXT NOT NULL,
  industry TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.branches (
  branch_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES public.organizations(org_id),
  branch_name TEXT NOT NULL,
  address TEXT,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Roles (ROL-002 through ROL-006 ONLY; ROL-001 is strictly prohibited in ORG-001)
CREATE TABLE IF NOT EXISTS public.roles (
  role_id TEXT PRIMARY KEY CHECK (role_id IN ('ROL-002', 'ROL-003', 'ROL-004', 'ROL-005', 'ROL-006')),
  role_name TEXT NOT NULL,
  description TEXT
);

-- 2. Users, Customers & Suppliers
CREATE TABLE IF NOT EXISTS public.users (
  user_id TEXT PRIMARY KEY,
  auth_user_id UUID UNIQUE,
  org_id TEXT NOT NULL DEFAULT 'ORG-001' REFERENCES public.organizations(org_id),
  branch_id TEXT REFERENCES public.branches(branch_id),
  role_id TEXT NOT NULL REFERENCES public.roles(role_id),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  contact_no TEXT,
  avatar_url TEXT,
  must_change_password BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.customers (
  customer_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL DEFAULT 'ORG-001' REFERENCES public.organizations(org_id),
  user_id TEXT REFERENCES public.users(user_id),
  full_name TEXT NOT NULL,
  contact_no TEXT,
  email TEXT,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.customer_addresses (
  address_id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES public.customers(customer_id),
  full_name TEXT NOT NULL,
  contact_no TEXT NOT NULL,
  street_address TEXT NOT NULL,
  barangay TEXT NOT NULL,
  city TEXT NOT NULL,
  province TEXT NOT NULL,
  postal_code TEXT,
  is_default BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.suppliers (
  supplier_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL DEFAULT 'ORG-001' REFERENCES public.organizations(org_id),
  user_id TEXT REFERENCES public.users(user_id),
  supplier_name TEXT NOT NULL,
  contact_info TEXT,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Products, Inventory & Stock Movements
CREATE TABLE IF NOT EXISTS public.products (
  product_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL DEFAULT 'ORG-001' REFERENCES public.organizations(org_id),
  branch_id TEXT REFERENCES public.branches(branch_id),
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL,
  type TEXT,
  price NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
  reorder_level INTEGER NOT NULL DEFAULT 5 CHECK (reorder_level >= 0),
  sizes TEXT[] NOT NULL DEFAULT ARRAY['XS', 'S', 'M', 'L', 'XL'],
  colors TEXT[] NOT NULL DEFAULT ARRAY['Cream', 'Espresso'],
  gallery JSONB NOT NULL DEFAULT '[]'::jsonb,
  image_url TEXT,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.inventory (
  inventory_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL DEFAULT 'ORG-001' REFERENCES public.organizations(org_id),
  branch_id TEXT NOT NULL REFERENCES public.branches(branch_id),
  product_id TEXT NOT NULL REFERENCES public.products(product_id),
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  reserved_qty INTEGER NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
  reorder_level INTEGER NOT NULL DEFAULT 5 CHECK (reorder_level >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (branch_id, product_id)
);

CREATE TABLE IF NOT EXISTS public.stock_movements (
  movement_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL DEFAULT 'ORG-001' REFERENCES public.organizations(org_id),
  branch_id TEXT NOT NULL REFERENCES public.branches(branch_id),
  product_id TEXT NOT NULL REFERENCES public.products(product_id),
  movement_type TEXT NOT NULL CHECK (movement_type IN ('IN', 'OUT', 'ADJUSTMENT', 'RESERVE', 'RELEASE')),
  quantity_delta INTEGER NOT NULL,
  reference_id TEXT,
  notes TEXT,
  created_by TEXT REFERENCES public.users(user_id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Orders, Order Items, Purchase Orders & Payment Logs
CREATE TABLE IF NOT EXISTS public.orders (
  order_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL DEFAULT 'ORG-001' REFERENCES public.organizations(org_id),
  branch_id TEXT NOT NULL REFERENCES public.branches(branch_id),
  customer_id TEXT NOT NULL REFERENCES public.customers(customer_id),
  cashier_user_id TEXT REFERENCES public.users(user_id),
  channel TEXT NOT NULL CHECK (channel IN ('Online', 'POS')),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('Cash', 'E-wallet')),
  ewallet_provider TEXT CHECK (ewallet_provider IN ('GCash', 'Maya', 'QR Ph')),
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  shipping_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  amount_received NUMERIC(12, 2),
  change_amount NUMERIC(12, 2),
  shipping_address JSONB,
  fulfillment_status TEXT NOT NULL DEFAULT 'Placed' CHECK (fulfillment_status IN ('Placed', 'Confirmed', 'Packed', 'Delivered')),
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Completed', 'Cancelled')),
  paymongo_checkout_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.order_items (
  order_item_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES public.orders(order_id),
  product_id TEXT NOT NULL REFERENCES public.products(product_id),
  product_name TEXT NOT NULL,
  size TEXT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12, 2) NOT NULL,
  line_total NUMERIC(12, 2) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.purchase_orders (
  po_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL DEFAULT 'ORG-001' REFERENCES public.organizations(org_id),
  branch_id TEXT NOT NULL REFERENCES public.branches(branch_id),
  supplier_id TEXT NOT NULL REFERENCES public.suppliers(supplier_id),
  product_id TEXT NOT NULL REFERENCES public.products(product_id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Pending', 'Approved', 'Ordered', 'Received')),
  created_by TEXT REFERENCES public.users(user_id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  received_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.payment_logs (
  log_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL DEFAULT 'ORG-001' REFERENCES public.organizations(org_id),
  order_id TEXT NOT NULL REFERENCES public.orders(order_id),
  payment_reference TEXT NOT NULL,
  event_type TEXT NOT NULL,
  status TEXT NOT NULL,
  raw_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Customer Bag & Wishlist (Soft-delete via status = 'Inactive')
CREATE TABLE IF NOT EXISTS public.wishlist_items (
  wishlist_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(user_id),
  product_id TEXT NOT NULL REFERENCES public.products(product_id),
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS public.cart_items (
  cart_item_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(user_id),
  product_id TEXT NOT NULL REFERENCES public.products(product_id),
  size TEXT NOT NULL DEFAULT 'M',
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.product_reviews (
  review_id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES public.products(product_id),
  order_id TEXT REFERENCES public.orders(order_id),
  user_id TEXT NOT NULL REFERENCES public.users(user_id),
  author_name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Safe additive column sync for existing Supabase instances
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS contact_no TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS type TEXT;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS reorder_level INTEGER NOT NULL DEFAULT 5;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS sizes TEXT[] NOT NULL DEFAULT ARRAY['XS', 'S', 'M', 'L', 'XL'];
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS colors TEXT[] NOT NULL DEFAULT ARRAY['Cream', 'Espresso'];
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS gallery JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS ewallet_provider TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS fulfillment_status TEXT NOT NULL DEFAULT 'Placed';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS shipping_address JSONB;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS paymongo_checkout_id TEXT;

-- 6. Prevent Org Manager (ROL-002) from modifying another user's full_name
CREATE OR REPLACE FUNCTION public.prevent_manager_name_edit()
RETURNS TRIGGER AS $$
DECLARE
  actor_role TEXT;
  actor_user_id TEXT;
BEGIN
  SELECT role_id, user_id INTO actor_role, actor_user_id
  FROM public.users
  WHERE auth_user_id = auth.uid()
  LIMIT 1;

  IF actor_role = 'ROL-002' AND OLD.user_id <> actor_user_id AND NEW.full_name IS DISTINCT FROM OLD.full_name THEN
    RAISE EXCEPTION 'Org Manager (ROL-002) cannot edit another user''s full_name';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_prevent_manager_name_edit ON public.users;
CREATE TRIGGER trg_prevent_manager_name_edit
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_manager_name_edit();

-- 7. Row Level Security (RLS)
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;

-- Helper functions for RLS
CREATE OR REPLACE FUNCTION public.app_user_role()
RETURNS TEXT AS $$
  SELECT role_id FROM public.users
  WHERE auth_user_id = auth.uid() AND status = 'Active' AND org_id = 'ORG-001'
  LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.app_user_id()
RETURNS TEXT AS $$
  SELECT user_id FROM public.users
  WHERE auth_user_id = auth.uid() AND status = 'Active' AND org_id = 'ORG-001'
  LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.app_user_branch()
RETURNS TEXT AS $$
  SELECT branch_id FROM public.users
  WHERE auth_user_id = auth.uid() AND status = 'Active' AND org_id = 'ORG-001'
  LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Public & authenticated read policies (idempotent)
DROP POLICY IF EXISTS "org_read" ON public.organizations;
CREATE POLICY "org_read" ON public.organizations FOR SELECT USING (org_id = 'ORG-001');

DROP POLICY IF EXISTS "branch_read" ON public.branches;
CREATE POLICY "branch_read" ON public.branches FOR SELECT USING (org_id = 'ORG-001');

DROP POLICY IF EXISTS "roles_read" ON public.roles;
CREATE POLICY "roles_read" ON public.roles FOR SELECT USING (role_id <> 'ROL-001');

DROP POLICY IF EXISTS "products_public_active_read" ON public.products;
CREATE POLICY "products_public_active_read" ON public.products
  FOR SELECT USING (
    org_id = 'ORG-001' AND (
      status = 'Active' OR public.app_user_role() IN ('ROL-002', 'ROL-003', 'ROL-004')
    )
  );

DROP POLICY IF EXISTS "products_manager_write" ON public.products;
CREATE POLICY "products_manager_write" ON public.products
  FOR ALL USING (org_id = 'ORG-001' AND public.app_user_role() = 'ROL-002')
  WITH CHECK (org_id = 'ORG-001' AND public.app_user_role() = 'ROL-002');

DROP POLICY IF EXISTS "inventory_staff_read" ON public.inventory;
CREATE POLICY "inventory_staff_read" ON public.inventory
  FOR SELECT USING (
    org_id = 'ORG-001' AND (
      public.app_user_role() = 'ROL-002'
      OR (public.app_user_role() IN ('ROL-003', 'ROL-004') AND branch_id = public.app_user_branch())
    )
  );

DROP POLICY IF EXISTS "inventory_write" ON public.inventory;
CREATE POLICY "inventory_write" ON public.inventory
  FOR ALL USING (
    org_id = 'ORG-001' AND (
      public.app_user_role() = 'ROL-002'
      OR (public.app_user_role() = 'ROL-003' AND branch_id = public.app_user_branch())
    )
  );

DROP POLICY IF EXISTS "users_self_read" ON public.users;
CREATE POLICY "users_self_read" ON public.users
  FOR SELECT USING (
    org_id = 'ORG-001' AND (
      user_id = public.app_user_id() OR public.app_user_role() = 'ROL-002'
    )
  );

DROP POLICY IF EXISTS "users_self_or_manager_update" ON public.users;
CREATE POLICY "users_self_or_manager_update" ON public.users
  FOR UPDATE USING (
    org_id = 'ORG-001' AND (
      user_id = public.app_user_id() OR public.app_user_role() = 'ROL-002'
    )
  );

DROP POLICY IF EXISTS "orders_read" ON public.orders;
CREATE POLICY "orders_read" ON public.orders
  FOR SELECT USING (
    org_id = 'ORG-001' AND (
      public.app_user_role() = 'ROL-002'
      OR (public.app_user_role() IN ('ROL-003', 'ROL-004') AND branch_id = public.app_user_branch())
      OR (public.app_user_role() = 'ROL-006' AND customer_id IN (
        SELECT customer_id FROM public.customers WHERE user_id = public.app_user_id()
      ))
    )
  );

DROP POLICY IF EXISTS "po_read" ON public.purchase_orders;
CREATE POLICY "po_read" ON public.purchase_orders
  FOR SELECT USING (
    org_id = 'ORG-001' AND (
      public.app_user_role() = 'ROL-002'
      OR (public.app_user_role() = 'ROL-003' AND branch_id = public.app_user_branch())
      OR (public.app_user_role() = 'ROL-005' AND supplier_id IN (
        SELECT supplier_id FROM public.suppliers WHERE user_id = public.app_user_id()
      ))
    )
  );

DROP POLICY IF EXISTS "payment_logs_manager_read" ON public.payment_logs;
CREATE POLICY "payment_logs_manager_read" ON public.payment_logs
  FOR SELECT USING (org_id = 'ORG-001' AND public.app_user_role() IN ('ROL-002', 'ROL-003'));

DROP POLICY IF EXISTS "product_reviews_public_read" ON public.product_reviews;
CREATE POLICY "product_reviews_public_read" ON public.product_reviews
  FOR SELECT USING (status = 'Active');

-- 8. Read-Only PostgreSQL Role for Super Admin Consolidated Reporting (paberola-super-admin)
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'super_admin_reader') THEN
    CREATE ROLE super_admin_reader WITH LOGIN PASSWORD 'ReplaceWithStrongSharedSecret2026!';
  END IF;
END
$$;

GRANT CONNECT ON DATABASE postgres TO super_admin_reader;
GRANT USAGE ON SCHEMA public TO super_admin_reader;

GRANT SELECT ON TABLE
  public.organizations, public.branches, public.products,
  public.orders, public.order_items, public.purchase_orders, public.suppliers
TO super_admin_reader;

DROP POLICY IF EXISTS "super_admin_read_orgs" ON public.organizations;
CREATE POLICY "super_admin_read_orgs" ON public.organizations FOR SELECT TO super_admin_reader USING (true);

DROP POLICY IF EXISTS "super_admin_read_branches" ON public.branches;
CREATE POLICY "super_admin_read_branches" ON public.branches FOR SELECT TO super_admin_reader USING (true);

DROP POLICY IF EXISTS "super_admin_read_products" ON public.products;
CREATE POLICY "super_admin_read_products" ON public.products FOR SELECT TO super_admin_reader USING (true);

DROP POLICY IF EXISTS "super_admin_read_orders" ON public.orders;
CREATE POLICY "super_admin_read_orders" ON public.orders FOR SELECT TO super_admin_reader USING (true);

DROP POLICY IF EXISTS "super_admin_read_order_items" ON public.order_items;
CREATE POLICY "super_admin_read_order_items" ON public.order_items FOR SELECT TO super_admin_reader USING (true);

DROP POLICY IF EXISTS "super_admin_read_pos" ON public.purchase_orders;
CREATE POLICY "super_admin_read_pos" ON public.purchase_orders FOR SELECT TO super_admin_reader USING (true);

DROP POLICY IF EXISTS "super_admin_read_suppliers" ON public.suppliers;
CREATE POLICY "super_admin_read_suppliers" ON public.suppliers FOR SELECT TO super_admin_reader USING (true);
