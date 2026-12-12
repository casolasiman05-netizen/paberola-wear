-- Celeste (PABEROLA Wear · ORG-001) Seed Data
-- Fixed Manager Account: USR-0002 (Cassandra, ROL-002). Do NOT seed USR-0001 or ROL-001.
-- Aligned with src/data/products.json (20 products: 15 clothing + 5 bags) and src/lib/demo-store.ts.

-- Ensure additive columns exist on pre-existing Supabase tables before seeding
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS contact_no TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS type TEXT;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS sizes TEXT[] NOT NULL DEFAULT ARRAY['XS', 'S', 'M', 'L', 'XL'];
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS colors TEXT[] NOT NULL DEFAULT ARRAY['Cream', 'Espresso'];
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS gallery JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS image_url TEXT;

INSERT INTO public.organizations (org_id, org_name, industry, status)
VALUES ('ORG-001', 'PABEROLA Wear', 'Clothing', 'Active')
ON CONFLICT (org_id) DO NOTHING;

INSERT INTO public.branches (branch_id, org_id, branch_name, address, status)
VALUES
  ('BRN-001', 'ORG-001', 'Talisay (Main) Branch', 'Talisay City, Negros Occidental', 'Active'),
  ('BRN-002', 'ORG-001', 'Bacolod Branch', 'Bacolod City, Negros Occidental', 'Active')
ON CONFLICT (branch_id) DO UPDATE SET
  branch_name = EXCLUDED.branch_name,
  address = EXCLUDED.address;

INSERT INTO public.roles (role_id, role_name, description)
VALUES
  ('ROL-002', 'Org Manager', 'Org-wide dashboard & analytics; manages products, inventory, orders, suppliers, and user access (role_id, branch_id, status only)'),
  ('ROL-003', 'Staff', 'Branch-scoped inventory/stock movements, PO receiving, and online order confirmation & fulfillment (no POS access)'),
  ('ROL-004', 'Cashier', 'Physical-store POS transactions (Cash and E-wallet) and branch order history (cannot cancel or refund orders)'),
  ('ROL-005', 'Supplier', 'Supplier Portal: view assigned purchase orders (CLO-PO-*) and update delivery/receipt status to Received'),
  ('ROL-006', 'Customer', 'Online storefront, bag, multi-address book, PayMongo E-wallet/COD checkout, own order tracking, and account settings')
ON CONFLICT (role_id) DO NOTHING;

-- Fixed Manager USR-0002 + Dynamic Users USR-1000+
INSERT INTO public.users (user_id, org_id, branch_id, role_id, full_name, email, contact_no, status)
VALUES
  ('USR-0002', 'ORG-001', NULL, 'ROL-002', 'Cassandra', 'manager@paberolawear.com', '09171000002', 'Active'),
  ('USR-1001', 'ORG-001', 'BRN-001', 'ROL-003', 'Juan Dela Cruz', 'staff@paberolawear.com', '09171001001', 'Active'),
  ('USR-1002', 'ORG-001', 'BRN-001', 'ROL-004', 'Ana Reyes', 'cashier@paberolawear.com', '09171001002', 'Active'),
  ('USR-1003', 'ORG-001', NULL, 'ROL-005', 'Marco Villanueva', 'supplier@paberolawear.com', '09171001003', 'Active'),
  ('USR-1004', 'ORG-001', NULL, 'ROL-006', 'Maria Santos', 'customer@paberolawear.com', '09171001004', 'Active'),
  ('USR-1005', 'ORG-001', 'BRN-002', 'ROL-003', 'Carlo Mendoza', 'staff.bacolod@paberolawear.com', '09171001005', 'Active'),
  ('USR-1006', 'ORG-001', 'BRN-002', 'ROL-004', 'Bianca Lopez', 'cashier.bacolod@paberolawear.com', '09171001006', 'Active')
ON CONFLICT (user_id) DO NOTHING;

-- Walk-in customer CLO-CUS-0000 + Registered customer CLO-CUS-0001
INSERT INTO public.customers (customer_id, org_id, user_id, full_name, contact_no, email, status)
VALUES
  ('CLO-CUS-0000', 'ORG-001', NULL, 'Walk-in Customer', NULL, NULL, 'Active'),
  ('CLO-CUS-0001', 'ORG-001', 'USR-1004', 'Maria Santos', '09171001004', 'customer@paberolawear.com', 'Active')
ON CONFLICT (customer_id) DO NOTHING;

INSERT INTO public.customer_addresses (address_id, customer_id, full_name, contact_no, street_address, barangay, city, province, postal_code, is_default, status)
VALUES
  ('ADDR-0001', 'CLO-CUS-0001', 'Maria Santos', '09171001004', '14 Mabini St.', 'Zone 4', 'Talisay City', 'Negros Occidental', '6115', true, 'Active')
ON CONFLICT (address_id) DO NOTHING;

INSERT INTO public.suppliers (supplier_id, org_id, user_id, supplier_name, contact_info, status)
VALUES
  ('CLO-SUP-0001', 'ORG-001', 'USR-1003', 'Atelier Manila Textiles', 'marco@ateliermanila.ph · 09171001003', 'Active'),
  ('CLO-SUP-0002', 'ORG-001', NULL, 'Visayas Woven Co.', 'orders@visayaswoven.ph · 09185550102', 'Active')
ON CONFLICT (supplier_id) DO NOTHING;

-- 20 Products (15 Clothing + 5 Bags) matching src/data/products.json
INSERT INTO public.products (product_id, org_id, branch_id, name, description, category, type, price, reorder_level, sizes, colors, gallery, image_url, status)
VALUES
  ('CLO-P-0001', 'ORG-001', 'BRN-002', 'Classic T-shirt', 'Cut from breathable combed organic cotton with a relaxed, everyday drape. Finished with a clean ribbed crew neckline designed for effortless layering.', 'Tops', 'Top', 590.00, 6, ARRAY['XS','S','M','L','XL'], ARRAY['Butter Yellow','Blush Pink'], '[{"url":"/assets/products/classic-t-shirt-butter-yellow.jpg","color":"Butter Yellow","hex":"#F3DF99","season":"Spring"},{"url":"/assets/products/classic-t-shirt-blush-pink.jpg","color":"Blush Pink","hex":"#E8B4BC","season":"Spring"}]'::jsonb, '/assets/products/classic-t-shirt-butter-yellow.jpg', 'Active'),
  ('CLO-P-0002', 'ORG-001', 'BRN-001', 'Button-up Shirt', 'Tailored from crisp lightweight cotton poplin with a structured collar and concealed placket. Pairs seamlessly with high-waisted trousers or casual denim.', 'Tops', 'Top', 1190.00, 6, ARRAY['XS','S','M','L','XL'], ARRAY['Icy White','Midnight Navy'], '[{"url":"/assets/products/button-up-shirt-icy-white.jpg","color":"Icy White","hex":"#F4F6F8","season":"Deep Winter"},{"url":"/assets/products/button-up-shirt-midnight-navy.jpg","color":"Midnight Navy","hex":"#1D2B44","season":"Deep Winter"}]'::jsonb, '/assets/products/button-up-shirt-icy-white.jpg', 'Active'),
  ('CLO-P-0003', 'ORG-001', 'BRN-001', 'Blouse', 'Softly draped woven blouse featuring delicate gathered cuffs and a fluid neckline. Crafted to move gracefully from workday meetings to evening dinners.', 'Tops', 'Top', 1290.00, 6, ARRAY['XS','S','M','L','XL'], ARRAY['Sky Blue','Soft Coral'], '[{"url":"/assets/products/blouse-sky-blue.jpg","color":"Sky Blue","hex":"#98C1D9","season":"Spring"},{"url":"/assets/products/blouse-soft-coral.jpg","color":"Soft Coral","hex":"#E58A7B","season":"Spring"}]'::jsonb, '/assets/products/blouse-sky-blue.jpg', 'Active'),
  ('CLO-P-0004', 'ORG-001', 'BRN-002', 'Knit Sweater', 'Medium-weight ribbed knit pullover spun from a soft cotton-wool blend for cozy warmth. Designed with slightly dropped shoulders and neat rib-knit trims.', 'Knitwear', 'Knitwear', 1690.00, 6, ARRAY['XS','S','M','L','XL'], ARRAY['Rust','Camel'], '[{"url":"/assets/products/knit-sweater-rust.jpg","color":"Rust","hex":"#A44A32","season":"Autumn"},{"url":"/assets/products/knit-sweater-camel.jpg","color":"Camel","hex":"#C19A6B","season":"Autumn"}]'::jsonb, '/assets/products/knit-sweater-rust.jpg', 'Active'),
  ('CLO-P-0005', 'ORG-001', 'BRN-001', 'Cardigan', 'Fine-gauge button-front cardigan with horn-style buttons and a relaxed boxy silhouette. Ideal for wearing buttoned up as a top or layered open over tees.', 'Knitwear', 'Knitwear', 1790.00, 6, ARRAY['XS','S','M','L','XL'], ARRAY['Emerald','Black'], '[{"url":"/assets/products/cardigan-emerald.jpg","color":"Emerald","hex":"#1F5E4B","season":"Deep Winter"},{"url":"/assets/products/cardigan-black.jpg","color":"Black","hex":"#1C1917","season":"Deep Winter"}]'::jsonb, '/assets/products/cardigan-emerald.jpg', 'Active'),
  ('CLO-P-0006', 'ORG-001', 'BRN-001', 'Straight-leg Jeans', 'Classic five-pocket straight-leg denim woven from sturdy non-stretch cotton twill. Features a flattering mid-to-high rise and a clean ankle-skimming hem.', 'Jeans', 'Jeans', 1890.00, 6, ARRAY['XS','S','M','L','XL'], ARRAY['Midnight Navy','Charcoal'], '[{"url":"/assets/products/straight-leg-jeans-midnight-navy.jpg","color":"Midnight Navy","hex":"#1D2B44","season":"Deep Winter"},{"url":"/assets/products/straight-leg-jeans-charcoal.jpg","color":"Charcoal","hex":"#3A3B3C","season":"Deep Winter"}]'::jsonb, '/assets/products/straight-leg-jeans-midnight-navy.jpg', 'Active'),
  ('CLO-P-0007', 'ORG-001', 'BRN-002', 'Wide-leg Jeans', 'High-waisted wide-leg denim with an elongated silhouette and soft garment-washed finish. Engineered for relaxed movement with subtle front utility stitching.', 'Jeans', 'Jeans', 1990.00, 6, ARRAY['XS','S','M','L','XL'], ARRAY['Camel','Chestnut'], '[{"url":"/assets/products/wide-leg-jeans-camel.jpg","color":"Camel","hex":"#C19A6B","season":"Autumn"},{"url":"/assets/products/wide-leg-jeans-chestnut.jpg","color":"Chestnut","hex":"#6E473B","season":"Autumn"}]'::jsonb, '/assets/products/wide-leg-jeans-camel.jpg', 'Active'),
  ('CLO-P-0008', 'ORG-001', 'BRN-001', 'Tailored Trousers', 'High-rise pleated trousers crafted from smooth suiting twill with crisp front creases. Designed with side slip pockets and a fluid full-length leg.', 'Bottoms', 'Bottom', 1850.00, 6, ARRAY['XS','S','M','L','XL'], ARRAY['Olive','Chestnut'], '[{"url":"/assets/products/tailored-trousers-olive.jpg","color":"Olive","hex":"#6B7042","season":"Autumn"},{"url":"/assets/products/tailored-trousers-chestnut.jpg","color":"Chestnut","hex":"#6E473B","season":"Autumn"}]'::jsonb, '/assets/products/tailored-trousers-olive.jpg', 'Active'),
  ('CLO-P-0009', 'ORG-001', 'BRN-001', 'Pleated Skirt', 'A-line midi skirt featuring crisp knife pleats and a comfortable elasticated back waistband. Moves effortlessly with a lightweight woven satin-matte finish.', 'Bottoms', 'Bottom', 1490.00, 6, ARRAY['XS','S','M','L','XL'], ARRAY['Mint','Peach'], '[{"url":"/assets/products/pleated-skirt-mint.jpg","color":"Mint","hex":"#A8D5BA","season":"Spring"},{"url":"/assets/products/pleated-skirt-peach.jpg","color":"Peach","hex":"#F2B8A0","season":"Spring"}]'::jsonb, '/assets/products/pleated-skirt-mint.jpg', 'Active'),
  ('CLO-P-0010', 'ORG-001', 'BRN-002', 'Midi Dress', 'Timeless linen-blend midi dress with a gently fitted bodice and softly flared skirt. Includes discreet side-seam pockets and breathable natural lining.', 'Dresses', 'Dress', 2290.00, 6, ARRAY['XS','S','M','L','XL'], ARRAY['Rust','Mustard'], '[{"url":"/assets/products/midi-dress-rust.jpg","color":"Rust","hex":"#A44A32","season":"Autumn"},{"url":"/assets/products/midi-dress-mustard.jpg","color":"Mustard","hex":"#D4A03C","season":"Autumn"}]'::jsonb, '/assets/products/midi-dress-rust.jpg', 'Active'),
  ('CLO-P-0011', 'ORG-001', 'BRN-001', 'Utility Jumpsuit', 'All-in-one tailored cotton-twill jumpsuit with a belted waist and chest patch pockets. Offers an effortless, structured silhouette with rolled-cuff versatility.', 'Dresses', 'One-piece', 2490.00, 6, ARRAY['XS','S','M','L','XL'], ARRAY['Olive','Camel'], '[{"url":"/assets/products/utility-jumpsuit-olive.jpg","color":"Olive","hex":"#6B7042","season":"Autumn"},{"url":"/assets/products/utility-jumpsuit-camel.jpg","color":"Camel","hex":"#C19A6B","season":"Autumn"}]'::jsonb, '/assets/products/utility-jumpsuit-olive.jpg', 'Active'),
  ('CLO-P-0012', 'ORG-001', 'BRN-001', 'Structured Blazer', 'Single-breasted tailored blazer with lightly padded shoulders and crisp notched lapels. Fully lined in smooth twill for polished all-day layering.', 'Outerwear', 'Outerwear', 2890.00, 6, ARRAY['XS','S','M','L','XL'], ARRAY['Charcoal','Burgundy'], '[{"url":"/assets/products/structured-blazer-charcoal.jpg","color":"Charcoal","hex":"#3A3B3C","season":"Deep Winter"},{"url":"/assets/products/structured-blazer-burgundy.jpg","color":"Burgundy","hex":"#6E2630","season":"Deep Winter"}]'::jsonb, '/assets/products/structured-blazer-charcoal.jpg', 'Active'),
  ('CLO-P-0013', 'ORG-001', 'BRN-002', 'Long Coat', 'Double-faced wool-blend overcoat tailored in a relaxed calf-length cut with deep welt pockets. Finished with a storm lapel and tie belt for refined cold-weather polish.', 'Outerwear', 'Outerwear', 3490.00, 6, ARRAY['XS','S','M','L','XL'], ARRAY['Camel','Chestnut'], '[{"url":"/assets/products/long-coat-camel.jpg","color":"Camel","hex":"#C19A6B","season":"Autumn"},{"url":"/assets/products/long-coat-chestnut.jpg","color":"Chestnut","hex":"#6E473B","season":"Autumn"}]'::jsonb, '/assets/products/long-coat-camel.jpg', 'Active'),
  ('CLO-P-0014', 'ORG-001', 'BRN-001', 'Pullover Hoodie', 'Heavyweight brushed French terry hoodie with a double-layered hood and kangaroo pocket. Washed for lived-in softness while holding a clean boxy shape.', 'Loungewear', 'Loungewear', 1390.00, 6, ARRAY['XS','S','M','L','XL'], ARRAY['Black','Emerald'], '[{"url":"/assets/products/pullover-hoodie-black.jpg","color":"Black","hex":"#1C1917","season":"Deep Winter"},{"url":"/assets/products/pullover-hoodie-emerald.jpg","color":"Emerald","hex":"#1F5E4B","season":"Deep Winter"}]'::jsonb, '/assets/products/pullover-hoodie-black.jpg', 'Active'),
  ('CLO-P-0015', 'ORG-001', 'BRN-001', 'Pajama Set', 'Two-piece piped modal-cotton sleepwear set with a notched-collar button top and drawstring trousers. Ultra-soft and breathable for restful nights and slow mornings.', 'Loungewear', 'Loungewear', 1450.00, 6, ARRAY['XS','S','M','L','XL'], ARRAY['Blush Pink','Butter Yellow'], '[{"url":"/assets/products/pajama-set-blush-pink.jpg","color":"Blush Pink","hex":"#E8B4BC","season":"Spring"},{"url":"/assets/products/pajama-set-butter-yellow.jpg","color":"Butter Yellow","hex":"#F3DF99","season":"Spring"}]'::jsonb, '/assets/products/pajama-set-blush-pink.jpg', 'Active'),
  ('CLO-P-0016', 'ORG-001', 'BRN-002', 'Tote Bag', 'Architectural everyday tote crafted from pebbled vegan leather with reinforced top handles. Spacious enough for a 14-inch laptop and daily essentials.', 'Bags', 'Bag · Tote', 1890.00, 4, ARRAY['One Size'], ARRAY['Camel','Burnt Orange'], '[{"url":"/assets/products/tote-bag-camel.jpg","color":"Camel","hex":"#C19A6B","season":"Autumn"},{"url":"/assets/products/tote-bag-burnt-orange.jpg","color":"Burnt Orange","hex":"#C45B28","season":"Autumn"}]'::jsonb, '/assets/products/tote-bag-camel.jpg', 'Active'),
  ('CLO-P-0017', 'ORG-001', 'BRN-001', 'Crossbody Bag', 'Compact saddle-inspired crossbody bag with an adjustable leather strap and magnetic flap closure. Designed with an interior zip pocket to keep essentials organized.', 'Bags', 'Bag · Crossbody', 1590.00, 4, ARRAY['One Size'], ARRAY['Black','Burgundy'], '[{"url":"/assets/products/crossbody-bag-black.jpg","color":"Black","hex":"#1C1917","season":"Deep Winter"},{"url":"/assets/products/crossbody-bag-burgundy.jpg","color":"Burgundy","hex":"#6E2630","season":"Deep Winter"}]'::jsonb, '/assets/products/crossbody-bag-black.jpg', 'Active'),
  ('CLO-P-0018', 'ORG-001', 'BRN-001', 'Backpack', 'Minimalist commuter backpack in water-resistant matte canvas with padded shoulder straps. Features a sleek front zip compartment and cushioned laptop sleeve.', 'Bags', 'Bag · Backpack', 2190.00, 4, ARRAY['One Size'], ARRAY['Olive','Chestnut'], '[{"url":"/assets/products/backpack-olive.jpg","color":"Olive","hex":"#6B7042","season":"Autumn"},{"url":"/assets/products/backpack-chestnut.jpg","color":"Chestnut","hex":"#6E473B","season":"Autumn"}]'::jsonb, '/assets/products/backpack-olive.jpg', 'Active'),
  ('CLO-P-0019', 'ORG-001', 'BRN-002', 'Clutch', 'Softly pleated evening clutch with a sculptural magnetic frame and detachable chain strap. Sized to carry your phone, cards, and evening touch-ups.', 'Bags', 'Bag · Clutch', 1250.00, 4, ARRAY['One Size'], ARRAY['Soft Coral','Peach'], '[{"url":"/assets/products/clutch-soft-coral.jpg","color":"Soft Coral","hex":"#E58A7B","season":"Spring"},{"url":"/assets/products/clutch-peach.jpg","color":"Peach","hex":"#F2B8A0","season":"Spring"}]'::jsonb, '/assets/products/clutch-soft-coral.jpg', 'Active'),
  ('CLO-P-0020', 'ORG-001', 'BRN-001', 'Shoulder Bag', 'Sleek crescent shoulder bag in smooth matte leather with tonal stitching and brushed metal hardware. Sits comfortably under the arm for effortless day-to-night wear.', 'Bags', 'Bag · Shoulder', 1750.00, 4, ARRAY['One Size'], ARRAY['Midnight Navy','Icy White'], '[{"url":"/assets/products/shoulder-bag-midnight-navy.jpg","color":"Midnight Navy","hex":"#1D2B44","season":"Deep Winter"},{"url":"/assets/products/shoulder-bag-icy-white.jpg","color":"Icy White","hex":"#F4F6F8","season":"Deep Winter"}]'::jsonb, '/assets/products/shoulder-bag-midnight-navy.jpg', 'Active')
ON CONFLICT (product_id) DO UPDATE SET
  branch_id = EXCLUDED.branch_id,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  type = EXCLUDED.type,
  price = EXCLUDED.price,
  reorder_level = EXCLUDED.reorder_level,
  sizes = EXCLUDED.sizes,
  colors = EXCLUDED.colors,
  gallery = EXCLUDED.gallery,
  image_url = EXCLUDED.image_url,
  status = EXCLUDED.status;

-- Inventory for all 20 products
INSERT INTO public.inventory (inventory_id, org_id, branch_id, product_id, quantity, reserved_qty, reorder_level)
VALUES
  ('INV-0001', 'ORG-001', 'BRN-002', 'CLO-P-0001', 18, 1, 6),
  ('INV-0002', 'ORG-001', 'BRN-001', 'CLO-P-0002', 4, 1, 6),
  ('INV-0003', 'ORG-001', 'BRN-001', 'CLO-P-0003', 16, 0, 6),
  ('INV-0004', 'ORG-001', 'BRN-002', 'CLO-P-0004', 15, 0, 6),
  ('INV-0005', 'ORG-001', 'BRN-001', 'CLO-P-0005', 4, 0, 6),
  ('INV-0006', 'ORG-001', 'BRN-001', 'CLO-P-0006', 13, 0, 6),
  ('INV-0007', 'ORG-001', 'BRN-002', 'CLO-P-0007', 12, 0, 6),
  ('INV-0008', 'ORG-001', 'BRN-001', 'CLO-P-0008', 18, 0, 6),
  ('INV-0009', 'ORG-001', 'BRN-001', 'CLO-P-0009', 17, 0, 6),
  ('INV-0010', 'ORG-001', 'BRN-002', 'CLO-P-0010', 16, 0, 6),
  ('INV-0011', 'ORG-001', 'BRN-001', 'CLO-P-0011', 15, 0, 6),
  ('INV-0012', 'ORG-001', 'BRN-001', 'CLO-P-0012', 14, 0, 6),
  ('INV-0013', 'ORG-001', 'BRN-002', 'CLO-P-0013', 13, 0, 6),
  ('INV-0014', 'ORG-001', 'BRN-001', 'CLO-P-0014', 12, 0, 6),
  ('INV-0015', 'ORG-001', 'BRN-001', 'CLO-P-0015', 18, 0, 6),
  ('INV-0016', 'ORG-001', 'BRN-002', 'CLO-P-0016', 17, 0, 4),
  ('INV-0017', 'ORG-001', 'BRN-001', 'CLO-P-0017', 16, 0, 4),
  ('INV-0018', 'ORG-001', 'BRN-001', 'CLO-P-0018', 15, 0, 4),
  ('INV-0019', 'ORG-001', 'BRN-002', 'CLO-P-0019', 14, 0, 4),
  ('INV-0020', 'ORG-001', 'BRN-001', 'CLO-P-0020', 13, 0, 4)
ON CONFLICT (inventory_id) DO UPDATE SET
  branch_id = EXCLUDED.branch_id,
  quantity = EXCLUDED.quantity,
  reserved_qty = EXCLUDED.reserved_qty,
  reorder_level = EXCLUDED.reorder_level;

-- Sample Orders & Items aligned with new catalog
INSERT INTO public.orders (order_id, org_id, branch_id, customer_id, channel, payment_method, ewallet_provider, subtotal, shipping_fee, total_amount, fulfillment_status, status)
VALUES
  ('CLO-O-0001', 'ORG-001', 'BRN-002', 'CLO-CUS-0001', 'Online', 'E-wallet', 'GCash', 1690.00, 0.00, 1690.00, 'Placed', 'Cancelled'),
  ('CLO-O-0002', 'ORG-001', 'BRN-001', 'CLO-CUS-0000', 'POS', 'Cash', NULL, 1290.00, 0.00, 1290.00, 'Delivered', 'Completed'),
  ('CLO-O-0003', 'ORG-001', 'BRN-001', 'CLO-CUS-0001', 'Online', 'E-wallet', 'GCash', 2370.00, 0.00, 2370.00, 'Placed', 'Pending')
ON CONFLICT (order_id) DO UPDATE SET
  subtotal = EXCLUDED.subtotal,
  total_amount = EXCLUDED.total_amount;

INSERT INTO public.order_items (order_item_id, order_id, product_id, product_name, size, quantity, unit_price, line_total)
VALUES
  ('OI-0001', 'CLO-O-0001', 'CLO-P-0004', 'Knit Sweater', 'M · Rust', 1, 1690.00, 1690.00),
  ('OI-0002', 'CLO-O-0002', 'CLO-P-0003', 'Blouse', 'S · Sky Blue', 1, 1290.00, 1290.00),
  ('OI-0003', 'CLO-O-0003', 'CLO-P-0002', 'Button-up Shirt', 'S · Icy White', 1, 1190.00, 1190.00),
  ('OI-0004', 'CLO-O-0003', 'CLO-P-0001', 'Classic T-shirt', 'M · Blush Pink', 2, 590.00, 1180.00)
ON CONFLICT (order_item_id) DO UPDATE SET
  product_name = EXCLUDED.product_name,
  size = EXCLUDED.size,
  unit_price = EXCLUDED.unit_price,
  line_total = EXCLUDED.line_total;

INSERT INTO public.purchase_orders (po_id, org_id, branch_id, supplier_id, product_id, quantity, unit_cost, total_cost, status, created_by)
VALUES
  ('CLO-PO-0001', 'ORG-001', 'BRN-001', 'CLO-SUP-0001', 'CLO-P-0002', 20, 450.00, 9000.00, 'Ordered', 'USR-0002'),
  ('CLO-PO-0002', 'ORG-001', 'BRN-002', 'CLO-SUP-0001', 'CLO-P-0005', 15, 600.00, 9000.00, 'Pending', 'USR-0002')
ON CONFLICT (po_id) DO NOTHING;

INSERT INTO public.payment_logs (log_id, org_id, order_id, payment_reference, event_type, status)
VALUES
  ('PAY-0001', 'ORG-001', 'CLO-O-0002', 'CASH-BRN-001-0002', 'pos.cash.completed', 'Completed'),
  ('PAY-0002', 'ORG-001', 'CLO-O-0003', 'PM-CHK-0003', 'checkout_session.created', 'Pending')
ON CONFLICT (log_id) DO NOTHING;

INSERT INTO public.product_reviews (review_id, product_id, order_id, user_id, author_name, rating, comment, status)
VALUES
  ('REV-0001', 'CLO-P-0001', NULL, 'USR-1004', 'Maria S.', 5, 'Soft breathable cotton tee and true to size.', 'Active'),
  ('REV-0002', 'CLO-P-0002', NULL, 'USR-1004', 'Jessica M.', 5, 'Crisp cotton poplin with a clean tailored collar.', 'Active')
ON CONFLICT (review_id) DO NOTHING;
