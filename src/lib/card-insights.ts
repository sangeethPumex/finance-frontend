import type { Advice, BillPoint, Card, CardAnalytics } from "@/lib/api";
import { inr } from "@/lib/money";

/** What the user can know about a card's bill. "Nothing due" and "we don't know" are different states and must never look alike. */
export type Knowledge = "verified" | "stale" | "missing";

export const isCredit = (c: Card) => c.kind !== "paylater";
export const knowledge = (c: Card): Knowledge => (!c.statement?.imported ? "missing" : c.statement.stale ? "stale" : "verified");

export type Band = "low" | "moderate" | "high";
/** The bands credit scores care about: under 30%, under 70%, beyond. */
export const band = (u: number): Band => (u < 0.3 ? "low" : u < 0.7 ? "moderate" : "high");
export const BAND_LABEL: Record<Band, string> = { low: "Low utilisation", moderate: "Moderate utilisation", high: "High utilisation" };

export type Due = { card: Card; st: NonNullable<Card["statement"]>; level: "overdue" | "soon" | "later" };

export type Exposure = {
  limit: number; used: number; available: number; util: number | undefined; band?: Band;
  dues: Due[]; owing: number; month: { key: string; label: string; paise: number }[];
  missing: Card[]; stale: Card[]; creditCards: number;
  interestIfMin: { card: Card; paise: number }[]; interestIfMinTotal: number;
};

const monthKey = (iso: string) => iso.slice(0, 7);
const monthName = (key: string) => new Date(`${key}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });

/** Limits, outstanding, what is due and when, and which cards have no trustworthy statement. */
export function exposure(cards: Card[]): Exposure {
  // a card that shares carries its owner's limit, so only owners add to the total or the limit would count twice
  const limit = cards.reduce((t, c) => t + (c.shared_with ? 0 : c.limit_paise ?? 0), 0);
  const used = cards.filter((c) => c.limit_paise).reduce((t, c) => t + c.used_paise, 0);
  const dues: Due[] = cards
    .flatMap((c) => (c.statement && c.statement.unpaid_paise > 0 && c.statement.status !== "paid" && c.statement.status !== "no_due" ? [{ card: c, st: c.statement, level: (c.statement.status === "overdue" || c.statement.days_to_due < 0 ? "overdue" : c.statement.days_to_due <= 7 ? "soon" : "later") as Due["level"] }] : []))
    .sort((a, b) => a.st.due_date.localeCompare(b.st.due_date));
  const byMonth = new Map<string, number>();
  for (const d of dues) byMonth.set(monthKey(d.st.due_date), (byMonth.get(monthKey(d.st.due_date)) ?? 0) + d.st.unpaid_paise);
  const credit = cards.filter(isCredit);
  const interestIfMin = dues.filter((d) => d.st.interest_if_min_paise > 0).map((d) => ({ card: d.card, paise: d.st.interest_if_min_paise })).sort((a, b) => b.paise - a.paise);
  return {
    limit, used, available: Math.max(limit - used, 0), util: limit > 0 ? used / limit : undefined, band: limit > 0 ? band(used / limit) : undefined,
    dues, owing: dues.reduce((t, d) => t + d.st.unpaid_paise, 0),
    month: [...byMonth].map(([key, paise]) => ({ key, label: monthName(key), paise })),
    missing: credit.filter((c) => knowledge(c) === "missing"), stale: credit.filter((c) => knowledge(c) === "stale"), creditCards: credit.length,
    interestIfMin, interestIfMinTotal: interestIfMin.reduce((t, i) => t + i.paise, 0),
  };
}

export type Spend = {
  months: { m: string; spend: number; fees: number; n: number }[];
  last?: { m: string; spend: number; fees: number; n: number }; avg: number; peak?: { m: string; spend: number };
  fees: number; vsAvg?: number; vsPrev?: number; peakTimes?: number; partial: boolean; cards: number;
};

const next = (m: string) => { const [y, mo] = m.split("-").map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`; };

/** Spending per statement month across cards. A month with no statement at all is n = 0: unknown, not zero. */
export function spending(bills: BillPoint[]): Spend {
  if (bills.length === 0) return { months: [], avg: 0, fees: 0, partial: false, cards: 0 };
  const sorted = [...bills].sort((a, b) => a.date.localeCompare(b.date));
  const months: Spend["months"] = [];
  for (let m = monthKey(sorted[0].date); m <= monthKey(sorted[sorted.length - 1].date); m = next(m)) {
    const here = bills.filter((b) => b.date.startsWith(m));
    months.push({ m, spend: here.reduce((t, b) => t + b.spends_paise, 0), fees: here.reduce((t, b) => t + b.charges_paise, 0), n: new Set(here.map((b) => b.card_id)).size });
  }
  const have = months.filter((x) => x.n > 0), last = have[have.length - 1];
  const cards = new Set(bills.map((b) => b.card_id)).size;
  const avg = have.reduce((t, x) => t + x.spend, 0) / have.length;
  const peak = have.reduce((b, x) => (x.spend > b.spend ? x : b));
  const prev = months[months.indexOf(last) - 1];
  return {
    months, last, avg, peak, fees: have.reduce((t, x) => t + x.fees, 0), cards,
    vsAvg: have.length > 1 && avg > 0 ? ((last.spend - avg) / avg) * 100 : undefined,
    vsPrev: prev && prev.n > 0 && prev.spend > 0 ? ((last.spend - prev.spend) / prev.spend) * 100 : undefined,
    peakTimes: avg > 0 ? peak.spend / avg : undefined,
    partial: last.n < cards,
  };
}

/** The longest a purchase can wait unpaid with no interest: a full cycle, then the days from statement to due date. Needs both days set. */
export function interestFreeDays(c: Card): number | undefined {
  if (!isCredit(c) || !c.billing_day || !c.due_day) return undefined;
  const gap = (c.due_day - c.billing_day + 30) % 30 || 30;
  return 30 + gap;
}

export type InsightKind = "action" | "risk" | "opportunity" | "observation" | "data";
export const KIND_LABEL: Record<InsightKind, string> = { action: "Action required", risk: "Risk", opportunity: "Opportunity", observation: "Observation", data: "Incomplete data" };
export type Insight = {
  id: string; kind: InsightKind; rank: number; title: string; body?: string;
  /** The focal number: a rupee amount or a duration, with what it measures. */
  figure?: { value: string; label: string }; breakdown?: { label: string; value: string }[];
  action?: { label: string; card?: Card; type: "upload" | "pay" };
};

const pl = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** Ranked by importance, not by when they were generated. Related advice is aggregated into one insight with its breakdown. */
export function insights(cards: Card[], x: Exposure, s: Spend, advice: Advice[], an?: CardAnalytics): Insight[] {
  const out: Insight[] = [];
  if (an && an.cash.accounts > 0 && !an.cash.covered) {
    out.push({ id: "cash", kind: "action", rank: 95, title: "Account balances may not cover upcoming bills", figure: { value: inr(an.cash.short_paise), label: "short over the next 30 days" },
      breakdown: an.cash.bills.map((b) => ({ label: b.name, value: b.covered ? "Covered" : `Short by ${inr(-b.cash_after_paise)}` })),
      body: `${inr(an.cash.cash_paise)} across your accounts against ${inr(an.cash.due_30d_paise)} in bills. Balances are not reserved for these bills, so other spending can widen the gap.` });
  }
  if (an && an.history.late > 0 && an.history.statements >= 2) {
    out.push({ id: "late", kind: "risk", rank: 66, title: "Some past bills were not paid by the due date", figure: { value: `${an.history.late} of ${an.history.statements}`, label: "judged statements missed the minimum by the due date" },
      body: "Judged from payments recorded in Catalyst. A payment that never reached the SMS or was not recorded by hand counts as missing: record it to correct this." });
  }
  if (an && an.projection.confidence !== "low" && an.deviation.mean_paise > 0 && an.projection.projected_paise > an.deviation.mean_paise * 1.25) {
    out.push({ id: "pace", kind: "observation", rank: 35, title: "This month is on pace to run above your usual", figure: { value: inr(an.projection.projected_paise), label: `projected card spending by month end, against a usual ${inr(an.deviation.mean_paise)}` },
      body: `Based on ${inr(an.projection.spent_paise)} spent in ${an.projection.days_elapsed} of ${an.projection.days_in_month} days. It assumes the pace continues.` });
  }
  if (an && an.emi.outstanding_paise > 0 && an.emi.committed_share >= 0.25) {
    out.push({ id: "emi", kind: "observation", rank: 38, title: "A large part of what you owe is instalments already committed", figure: { value: `${Math.round(an.emi.committed_share * 100)}%`, label: `of outstanding is EMI principal (${inr(an.emi.emi_left_paise)})` },
      breakdown: an.emi.cards.map((c) => ({ label: c.name, value: inr(c.emi_left_paise) })), body: `${inr(an.emi.emi_monthly_paise)} falls due each month. It is not new spending.` });
  }
  const overdue = x.dues.filter((d) => d.level === "overdue"), soon = x.dues.filter((d) => d.level === "soon");
  if (overdue.length) {
    out.push({ id: "overdue", kind: "action", rank: 100, title: `${pl(overdue.length, "payment")} overdue`, figure: { value: inr(overdue.reduce((t, d) => t + d.st.unpaid_paise, 0)), label: "overdue now" },
      breakdown: overdue.map((d) => ({ label: d.card.name, value: inr(d.st.unpaid_paise) })), body: "Late payments can add fees and interest. Pay what you can today and record it here.",
      action: { label: "Record payment", card: overdue[0].card, type: "pay" } });
  }
  if (soon.length) {
    out.push({ id: "soon", kind: "action", rank: 90, title: `${pl(soon.length, "payment")} due within a week`, figure: { value: inr(soon.reduce((t, d) => t + d.st.unpaid_paise, 0)), label: "due in 7 days" },
      breakdown: soon.map((d) => ({ label: d.card.name, value: `${inr(d.st.unpaid_paise)} · ${d.st.days_to_due === 0 ? "today" : `in ${pl(d.st.days_to_due, "day")}`}` })) });
  }
  if (x.interestIfMinTotal > 0) {
    out.push({ id: "interest", kind: "risk", rank: 80, title: "Cost of paying only the minimum", figure: { value: inr(x.interestIfMinTotal), label: "estimated interest if only minimums are paid" },
      breakdown: x.interestIfMin.map((i) => ({ label: i.card.name, value: inr(i.paise) })), body: `Across ${pl(x.interestIfMin.length, "card")} for the next billing period. Paying in full avoids it.` });
  } else {
    for (const a of advice.filter((a) => a.kind === "payoff")) out.push({ id: `payoff-${a.card}`, kind: "risk", rank: 60, title: a.title, body: a.body, figure: a.stakePaise > 0 ? { value: inr(a.stakePaise), label: "at stake" } : undefined });
  }
  if (x.util !== undefined && x.band !== "low") {
    out.push({ id: "util", kind: "risk", rank: x.band === "high" ? 85 : 55, title: `Utilisation is ${(x.util * 100).toFixed(1)}%`, figure: { value: inr(x.used), label: `of ${inr(x.limit)} limit in use` },
      body: x.band === "high" ? "Above 70% of your limit is in use. Paying down before the statement date lowers what is reported." : "Staying under 30% of the limit is the usual guide for a healthy credit profile." });
  }
  const ranked = cards.map((c) => ({ c, d: interestFreeDays(c) })).filter((r): r is { c: Card; d: number } => r.d !== undefined).sort((a, b) => b.d - a.d);
  if (ranked.length) {
    const [best, second] = ranked;
    out.push({ id: "cycle", kind: "opportunity", rank: 40, title: "Billing cycle opportunity", figure: { value: `~${best.d} days`, label: `potential interest-free period on ${best.c.name}` },
      body: `${second ? `Compared with about ${second.d} days on ${second.c.name}. ` : ""}Best when a purchase is made just after the statement date. Subject to card terms, eligibility and repayment status.` });
  }
  for (const a of advice.filter((a) => a.kind === "utilisation")) if (!out.some((o) => o.id === "util")) out.push({ id: `util-${a.card}`, kind: "risk", rank: 50, title: a.title, body: a.body });
  if (s.last && s.peak && s.peakTimes && s.peakTimes >= 1.5 && s.months.filter((m) => m.n > 0).length > 2) {
    out.push({ id: "spike", kind: "observation", rank: 30, title: `${monthName(s.peak.m)} spending stood out`, figure: { value: `${s.peakTimes.toFixed(1)}×`, label: "your monthly average" },
      body: `${inr(s.peak.spend)} against an average of ${inr(Math.round(s.avg))}. A single large purchase can explain this: it is not necessarily a problem.` });
  }
  const gone = [...x.missing, ...x.stale];
  if (gone.length) {
    out.push({ id: "data", kind: "data", rank: x.dues.length ? 45 : 70, title: gone.length === 1 ? `${gone[0].name} statement ${knowledge(gone[0]) === "stale" ? "is out of date" : "is missing"}` : `${gone.length} statements are missing or out of date`,
      body: "Upload the latest statement to improve payment forecasts and spending analysis.", breakdown: gone.length > 1 ? gone.map((c) => ({ label: c.name, value: knowledge(c) === "stale" ? "Out of date" : "Missing" })) : undefined,
      action: { label: "Upload statement", card: gone[0], type: "upload" } });
  }
  return out.sort((a, b) => b.rank - a.rank);
}

/** One honest sentence: what the numbers say, and what is not known. Never claims "healthy" while data is incomplete. */
export function summary(x: Exposure, s: Spend): { chips: { label: string; tone: "positive" | "attention" | "critical" | "muted" }[]; text: string } | null {
  if (x.limit === 0 && x.dues.length === 0 && x.creditCards === 0) return null;
  const chips: { label: string; tone: "positive" | "attention" | "critical" | "muted" }[] = [];
  if (x.band) chips.push({ label: BAND_LABEL[x.band].replace("utilisation", "credit utilisation"), tone: x.band === "low" ? "positive" : x.band === "moderate" ? "attention" : "critical" });
  const knownFees = s.cards > 0;
  if (knownFees) chips.push(s.fees > 0 ? { label: `${inr(s.fees)} interest and fees recorded`, tone: "critical" } : { label: "No recorded interest", tone: "positive" });
  const overdue = x.dues.filter((d) => d.level === "overdue");
  if (overdue.length) chips.push({ label: `${pl(overdue.length, "payment")} overdue`, tone: "critical" });

  const lead = x.util !== undefined ? `Your credit utilisation is ${(x.util * 100).toFixed(1)}%` : "Add card limits to see your credit utilisation";
  const feeText = !knownFees || x.util === undefined ? "" : (s.fees > 0 ? `, and ${inr(s.fees)} in interest or fees appears on your uploaded statements` : ", with no recorded interest or fees");
  const parts: string[] = [];
  if (x.dues.length) parts.push(`${inr(x.owing)} in upcoming bills across ${pl(x.dues.length, "statement")}`);
  const gone = x.missing.length + x.stale.length;
  if (gone) parts.push(`${pl(gone, "statement")} missing or out of date`);
  const tail = parts.length ? ` However, you have ${parts.join(" and ")}${gone ? ", so these figures may be incomplete" : ""}.` : "";
  return { chips, text: `${lead}${feeText}.${tail}` };
}
