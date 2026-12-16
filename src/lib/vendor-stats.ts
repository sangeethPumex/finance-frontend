export type Sale = { paise: number; at: string };
export type VendorStats = {
  total: number; count: number; avg: number; first: string; last: string;
  perMonth: number; gapDays: number | null;
  months: { month: string; total: number; count: number; avg: number }[];
  /** Average ticket of the last 3 months against everything before, as a percentage; null with under 2 months of history. */
  trendPct: number | null;
};

/** What a vendor has cost: totals, how often, and how the average payment moves month to month. Payments are spend only (no refunds). */
export function vendorStats(sales: Sale[]): VendorStats | null {
  if (!sales.length) return null;
  const s = [...sales].sort((a, b) => a.at.localeCompare(b.at));
  const total = s.reduce((t, x) => t + x.paise, 0);
  const by = new Map<string, { total: number; count: number }>();
  for (const x of s) {
    const m = x.at.slice(0, 7), c = by.get(m) ?? { total: 0, count: 0 };
    c.total += x.paise; c.count++;
    by.set(m, c);
  }
  const months = [...by].map(([month, c]) => ({ month, ...c, avg: Math.round(c.total / c.count) }));
  const first = s[0].at, last = s[s.length - 1].at;
  const span = (Date.parse(last) - Date.parse(first)) / 864e5;
  const spanMonths = Math.max(1, (+last.slice(0, 4) - +first.slice(0, 4)) * 12 + +last.slice(5, 7) - +first.slice(5, 7) + 1);
  const avgOf = (ms: typeof months) => { const n = ms.reduce((t, m) => t + m.count, 0); return n ? ms.reduce((t, m) => t + m.total, 0) / n : 0; };
  const recent = months.slice(-3), before = months.slice(0, -3);
  const trendPct = before.length && avgOf(before) > 0 ? ((avgOf(recent) - avgOf(before)) / avgOf(before)) * 100 : null;
  return { total, count: s.length, avg: Math.round(total / s.length), first, last, perMonth: s.length / spanMonths, gapDays: s.length > 1 ? span / (s.length - 1) : null, months, trendPct };
}
