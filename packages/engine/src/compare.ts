/**
 * Locale-independent string ordering for deterministic tie-breaks (B-160).
 * `localeCompare` follows the host's default collation, so exact ties could
 * order differently on another machine; this compares UTF-16 code units.
 */
export function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
