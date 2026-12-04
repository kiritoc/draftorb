/**
 * Number formatting for the pick screen (BL-066): en-US, no space before
 * `%`. Pick-screen only — other screens keep their own formatting.
 */

const COUNT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const ONE_DECIMAL = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** Whole number with thousands separators: 4529 -> "4,529". */
export function formatCount(n: number): string {
  return COUNT.format(n);
}

/** A fraction as a one-decimal percentage: 0.5174 -> "51.7%". */
export function formatPercent(fraction: number): string {
  return `${ONE_DECIMAL.format(fraction * 100)}%`;
}
