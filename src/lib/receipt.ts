import type { Order } from './types';
import { formatPrice } from './format';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Opens a clean, print-ready Celeste receipt window (supports Print or Save as PDF).
 */
export function openPrintableReceipt(order: Order): void {
  const win = window.open('', '_blank', 'width=760,height=920');
  if (!win) {
    window.print();
    return;
  }

  const itemsHtml = (order.items || [])
    .map(
      (it) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #e6ddd1;">
          <div style="font-weight:500;">${escapeHtml(it.product_name)}</div>
          <div style="font-size:12px;color:#7d6f63;">${it.size ? escapeHtml(it.size) + ' · ' : ''}Qty ${it.quantity} × ${formatPrice(it.unit_price)}</div>
        </td>
        <td style="padding:10px 0;border-bottom:1px solid #e6ddd1;text-align:right;font-weight:500;white-space:nowrap;">
          ${formatPrice(it.line_total)}
        </td>
      </tr>`
    )
    .join('');

  const addr = order.shipping_address;
  const addrHtml = addr
    ? `<div style="margin-top:18px;padding:12px 14px;background:#faf7f3;border:1px solid #e6ddd1;font-size:13px;">
        <div style="font-size:10px;letter-spacing:0.16em;text-transform:uppercase;color:#7d6f63;margin-bottom:4px;">Delivery Address</div>
        <div><b>${escapeHtml(addr.full_name || '')}</b>${addr.contact_no ? ' · ' + escapeHtml(addr.contact_no) : ''}</div>
        <div style="color:#7d6f63;margin-top:2px;">${escapeHtml(
          [addr.street_address, addr.barangay ? `Brgy. ${addr.barangay}` : '', addr.city, addr.province, addr.postal_code]
            .filter(Boolean)
            .join(', ')
        )}</div>
      </div>`
    : '';

  const paymentLabel =
    order.payment_method === 'Cash'
      ? order.channel === 'POS'
        ? 'Cash (In-store)'
        : 'Cash on Delivery (COD)'
      : `E-wallet (${order.ewallet_provider || 'E-wallet'})`;

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Celeste Receipt · ${escapeHtml(order.order_id)}</title>
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #231b16; background: #faf7f3; margin: 0; padding: 32px 20px; }
    .sheet { max-width: 620px; margin: 0 auto; background: #fff; border: 1px solid #e6ddd1; padding: 36px; }
    .brand { font-family: Georgia, serif; font-size: 28px; letter-spacing: 0.08em; }
    .sub { font-size: 9px; letter-spacing: 0.34em; color: #7d6f63; text-transform: uppercase; margin-top: 2px; }
    .meta { display: flex; justify-content: space-between; gap: 16px; border-top: 1px solid #e6ddd1; border-bottom: 1px solid #e6ddd1; padding: 14px 0; margin: 20px 0; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    .totals { margin-top: 16px; font-size: 14px; }
    .totals .row { display: flex; justify-content: space-between; padding: 4px 0; }
    .totals .grand { border-top: 1px solid #b9a58f; margin-top: 8px; padding-top: 10px; font-size: 18px; font-weight: 600; }
    .actions { max-width: 620px; margin: 16px auto 0; display: flex; justify-content: flex-end; gap: 10px; }
    .btn { background: #231b16; color: #fff; border: 1px solid #231b16; padding: 10px 20px; font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; cursor: pointer; }
    .btn.out { background: transparent; color: #231b16; }
    @media print { body { background: #fff; padding: 0; } .sheet { border: 0; padding: 0; } .actions { display: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;">
      <div>
        <div class="brand">CELESTE</div>
        <div class="sub">BY PABEROLA</div>
      </div>
      <div style="text-align:right;font-size:12px;color:#7d6f63;">
        <div style="font-size:10px;letter-spacing:0.16em;text-transform:uppercase;">Official Receipt</div>
        <div style="font-weight:600;color:#231b16;font-size:14px;margin-top:2px;">${escapeHtml(order.order_id)}</div>
      </div>
    </div>

    <div class="meta">
      <div><span style="color:#7d6f63;">Date:</span> <b>${new Date(order.created_at).toLocaleDateString()}</b></div>
      <div><span style="color:#7d6f63;">Payment:</span> <b>${escapeHtml(paymentLabel)}</b></div>
      <div><span style="color:#7d6f63;">Status:</span> <b>${escapeHtml(order.status)}</b></div>
    </div>

    <table>
      <tbody>${itemsHtml}</tbody>
    </table>

    <div class="totals">
      <div class="row"><span style="color:#7d6f63;">Subtotal</span><span>${formatPrice(order.subtotal)}</span></div>
      <div class="row"><span style="color:#7d6f63;">Shipping</span><span>${order.shipping_fee === 0 ? 'Free' : formatPrice(order.shipping_fee)}</span></div>
      <div class="row grand"><span>Total</span><span>${formatPrice(order.total_amount)}</span></div>
    </div>

    ${addrHtml}

    <p style="margin-top:28px;font-size:11px;color:#7d6f63;text-align:center;">
      © 2026 Celeste by PABEROLA. Thank you for shopping with us.
    </p>
  </div>

  <div class="actions">
    <button class="btn out" onclick="window.close()">Close</button>
    <button class="btn" onclick="window.print()">Print / Save PDF</button>
  </div>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}
