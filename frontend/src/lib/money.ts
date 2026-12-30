/**
 * An amount as a person means it: "1.500" and "1,500" are fifteen hundred, "12,5" and "12.50" twelve and a half.
 * One separator followed by exactly three digits groups thousands; otherwise it marks the decimals.
 * Returns undefined for an empty or unreadable box. 0 is a real amount.
 */
export function parseMoney(text: string): number | undefined {
  const s = text.replace(/[^0-9.,]/g, '');
  if (!/\d/.test(s)) return undefined;
  const last = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  let whole = s, decimals = '';
  if (last >= 0) {
    const mixed = s.includes('.') && s.includes(',');
    const repeated = s.split(s[last]).length > 2;
    const after = s.slice(last + 1);
    // "1,500.75": the last one is the decimals. "1.500.000" and "1.500": thousands. "12,5": decimals.
    if (mixed || (!repeated && !(after.length === 3 && /[1-9]/.test(s.slice(0, last))))) { whole = s.slice(0, last); decimals = after; }
  }
  const n = Number(`${whole.replace(/[.,]/g, '') || '0'}.${decimals.replace(/[.,]/g, '') || '0'}`);
  return Number.isFinite(n) ? n : undefined;
}
