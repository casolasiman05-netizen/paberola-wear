/**
 * Formats PHP currency cleanly with thousands separators.
 * Whole peso amounts omit trailing ".00" (e.g. ₱3,490); fractional amounts keep 2 decimals.
 */
export function formatPrice(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const isWhole = Math.abs(safe - Math.round(safe)) < 0.001;
  return `₱${safe.toLocaleString('en-PH', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  })}`;
}

/**
 * Formats PHP currency with thousands separators and fixed 2 decimal places (e.g. ₱1,452,300.00).
 * Ideal for management portals, POS, receipts, and financial tables.
 */
export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `₱${safe.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Formats integers/counts with thousands separators (e.g. 1,248).
 */
export function formatNumber(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('en-PH');
}

/**
 * Formats compact PHP currency for chart axis ticks (e.g. ₱1.2M, ₱450k, ₱850).
 */
export function formatCompactCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (Math.abs(safe) >= 1_000_000) {
    return `₱${(safe / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (Math.abs(safe) >= 1_000) {
    return `₱${(safe / 1_000).toFixed(safe >= 100_000 ? 0 : 1).replace(/\.0$/, '')}k`;
  }
  return `₱${Math.round(safe).toLocaleString('en-PH')}`;
}
