-- Celeste (PABEROLA Wear · ORG-001) — 3-Year Historical Seed (2024–2026)
-- Run AFTER supabase/schema.sql and supabase/seed.sql.
-- Safe & idempotent (ON CONFLICT DO NOTHING). Uses IDs starting at 0100+.

DO $$
DECLARE
  v_month_idx INTEGER;
  v_year INTEGER;
  v_month INTEGER;
  v_orders_in_month INTEGER;
  v_i INTEGER;
  v_seq INTEGER := 100;
  v_oi_seq INTEGER := 100;
  v_pay_seq INTEGER := 100;
  v_mov_seq INTEGER := 100;
  v_po_seq INTEGER := 100;
  v_day INTEGER;
  v_ts TIMESTAMPTZ;
  v_order_id TEXT;
  v_branch_id TEXT;
  v_channel TEXT;
  v_payment_method TEXT;
  v_provider TEXT;
  v_status TEXT;
  v_fulfillment TEXT;
  v_customer_id TEXT;
  v_cashier_id TEXT;
  v_item_count INTEGER;
  v_k INTEGER;
  v_prod_num INTEGER;
  v_prod RECORD;
  v_qty INTEGER;
  v_size TEXT;
  v_color TEXT;
  v_subtotal NUMERIC(12,2);
  v_shipping NUMERIC(12,2);
  v_total NUMERIC(12,2);
  v_po_qty INTEGER;
  v_po_cost NUMERIC(12,2);
BEGIN
  -- 36 months: Jan 2024 (0) through Dec 2026 (35)
  FOR v_month_idx IN 0..35 LOOP
    v_year := 2024 + (v_month_idx / 12);
    v_month := 1 + (v_month_idx % 12);

    -- Growth curve (2024 -> 2026) + Q4 (Nov/Dec) & Spring (Mar/Apr) seasonal peaks
    v_orders_in_month := 14 + (v_year - 2024) * 4;
    IF v_month IN (11, 12) THEN
      v_orders_in_month := v_orders_in_month + 8;
    ELSIF v_month IN (3, 4, 9, 10) THEN
      v_orders_in_month := v_orders_in_month + 3;
    END IF;

    -- Monthly restock Purchase Order (1 per month, alternating branches)
    v_po_seq := v_po_seq + 1;
    v_prod_num := 1 + ((v_month_idx * 3) % 20);
    SELECT product_id, price INTO v_prod
    FROM public.products
    WHERE product_id = 'CLO-P-' || LPAD(v_prod_num::TEXT, 4, '0');

    IF v_prod.product_id IS NOT NULL THEN
      v_po_qty := 15 + ((v_month_idx * 5) % 20);
      v_po_cost := ROUND((v_prod.price * 0.48)::NUMERIC, 2);
      v_ts := make_timestamptz(v_year, v_month, 5, 10, 0, 0, 'Asia/Manila');
      INSERT INTO public.purchase_orders (
        po_id, org_id, branch_id, supplier_id, product_id,
        quantity, unit_cost, total_cost, status, created_by, created_at, received_at
      ) VALUES (
        'CLO-PO-' || LPAD(v_po_seq::TEXT, 4, '0'),
        'ORG-001',
        CASE WHEN v_month_idx % 2 = 0 THEN 'BRN-001' ELSE 'BRN-002' END,
        CASE WHEN v_month_idx % 3 = 0 THEN 'CLO-SUP-0002' ELSE 'CLO-SUP-0001' END,
        v_prod.product_id,
        v_po_qty,
        v_po_cost,
        v_po_qty * v_po_cost,
        'Received',
        'USR-0002',
        v_ts,
        v_ts + INTERVAL '3 days'
      ) ON CONFLICT (po_id) DO NOTHING;
    END IF;

    FOR v_i IN 1..v_orders_in_month LOOP
      v_seq := v_seq + 1;
      v_order_id := 'CLO-O-' || LPAD(v_seq::TEXT, 4, '0');
      v_day := 1 + ((v_i * 7 + v_month_idx * 3) % 27);
      v_ts := make_timestamptz(v_year, v_month, v_day, 9 + (v_i % 10), (v_i * 11) % 60, 0, 'Asia/Manila');

      -- ~58% BRN-001 (Talisay Main), ~42% BRN-002 (Bacolod)
      v_branch_id := CASE WHEN (v_seq % 12) < 7 THEN 'BRN-001' ELSE 'BRN-002' END;
      -- ~55% Online, ~45% POS
      v_channel := CASE WHEN (v_seq % 9) < 5 THEN 'Online' ELSE 'POS' END;

      IF v_channel = 'POS' THEN
        v_customer_id := 'CLO-CUS-0000';
        v_cashier_id := 'USR-1002';
        v_payment_method := CASE WHEN (v_seq % 3) = 0 THEN 'E-wallet' ELSE 'Cash' END;
      ELSE
        v_customer_id := 'CLO-CUS-0001';
        v_cashier_id := NULL;
        v_payment_method := CASE WHEN (v_seq % 4) = 0 THEN 'Cash' ELSE 'E-wallet' END;
      END IF;

      IF v_payment_method = 'E-wallet' THEN
        v_provider := CASE (v_seq % 3)
          WHEN 0 THEN 'GCash'
          WHEN 1 THEN 'Maya'
          ELSE 'QR Ph'
        END;
      ELSE
        v_provider := NULL;
      END IF;

      -- ~92% Completed/Delivered, ~8% Cancelled (historical)
      IF (v_seq % 13) = 0 THEN
        v_status := 'Cancelled';
        v_fulfillment := 'Placed';
      ELSE
        v_status := 'Completed';
        v_fulfillment := 'Delivered';
      END IF;

      v_subtotal := 0;
      v_item_count := 1 + (v_seq % 2);

      -- Insert order shell first (updated after items)
      INSERT INTO public.orders (
        order_id, org_id, branch_id, customer_id, cashier_user_id,
        channel, payment_method, ewallet_provider,
        subtotal, shipping_fee, total_amount,
        fulfillment_status, status, created_at
      ) VALUES (
        v_order_id, 'ORG-001', v_branch_id, v_customer_id, v_cashier_id,
        v_channel, v_payment_method, v_provider,
        0, 0, 0,
        v_fulfillment, v_status, v_ts
      ) ON CONFLICT (order_id) DO NOTHING;

      FOR v_k IN 1..v_item_count LOOP
        v_oi_seq := v_oi_seq + 1;
        v_prod_num := 1 + ((v_seq * 3 + v_k * 5) % 20);
        SELECT product_id, name, price, sizes, colors INTO v_prod
        FROM public.products
        WHERE product_id = 'CLO-P-' || LPAD(v_prod_num::TEXT, 4, '0');

        IF v_prod.product_id IS NOT NULL THEN
          v_qty := 1 + ((v_seq + v_k) % 2);
          v_size := v_prod.sizes[1 + ((v_seq + v_k) % array_length(v_prod.sizes, 1))];
          v_color := COALESCE(v_prod.colors[1 + ((v_seq + v_k) % GREATEST(1, COALESCE(array_length(v_prod.colors, 1), 1)))], 'Default');
          v_subtotal := v_subtotal + (v_prod.price * v_qty);

          INSERT INTO public.order_items (
            order_item_id, order_id, product_id, product_name, size, quantity, unit_price, line_total
          ) VALUES (
            'OI-' || LPAD(v_oi_seq::TEXT, 4, '0'),
            v_order_id,
            v_prod.product_id,
            v_prod.name,
            v_size || ' · ' || v_color,
            v_qty,
            v_prod.price,
            v_prod.price * v_qty
          ) ON CONFLICT (order_item_id) DO NOTHING;

          IF v_status = 'Completed' THEN
            v_mov_seq := v_mov_seq + 1;
            INSERT INTO public.stock_movements (
              movement_id, org_id, branch_id, product_id, movement_type,
              quantity_delta, reference_id, notes, created_by, created_at
            ) VALUES (
              'MOV-' || LPAD(v_mov_seq::TEXT, 4, '0'),
              'ORG-001', v_branch_id, v_prod.product_id, 'OUT',
              -v_qty, v_order_id,
              CASE WHEN v_channel = 'POS' THEN 'POS sale' ELSE 'Online order fulfilled' END,
              v_cashier_id, v_ts
            ) ON CONFLICT (movement_id) DO NOTHING;
          END IF;
        END IF;
      END LOOP;

      v_shipping := CASE WHEN v_channel = 'Online' AND v_subtotal < 1500 THEN 120.00 ELSE 0.00 END;
      v_total := v_subtotal + v_shipping;

      UPDATE public.orders
      SET subtotal = v_subtotal,
          shipping_fee = v_shipping,
          total_amount = v_total,
          amount_received = CASE WHEN v_channel = 'POS' AND v_payment_method = 'Cash' THEN v_total ELSE NULL END,
          change_amount = CASE WHEN v_channel = 'POS' AND v_payment_method = 'Cash' THEN 0 ELSE NULL END
      WHERE order_id = v_order_id;

      v_pay_seq := v_pay_seq + 1;
      INSERT INTO public.payment_logs (
        log_id, org_id, order_id, payment_reference, event_type, status, created_at
      ) VALUES (
        'PAY-' || LPAD(v_pay_seq::TEXT, 4, '0'),
        'ORG-001',
        v_order_id,
        CASE WHEN v_payment_method = 'E-wallet' THEN 'cs_hist_' || v_order_id ELSE 'CASH-' || v_order_id END,
        CASE
          WHEN v_status = 'Cancelled' THEN 'checkout_session.payment.expired'
          WHEN v_channel = 'POS' THEN 'pos.cash.completed'
          ELSE 'checkout_session.payment.paid'
        END,
        v_status,
        v_ts
      ) ON CONFLICT (log_id) DO NOTHING;
    END LOOP;
  END LOOP;
END $$;
