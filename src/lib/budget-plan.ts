// The couple budget planner's maths, in the browser so totals move as you type. It mirrors ledger-api's internal/module/budgetplan/model.go
// (the server works the same figures out again on every save); change the two together. Money is integer paise, shares are basis points of partner A.

export type Bucket = "commitment" | "essential" | "flexible" | "card_dues" | "investment" | "wedding" | "other";
export type Owner = "a" | "b" | "shared";
export type SplitMode = "equal" | "income" | "custom";
export type AmountType = "fixed" | "estimated" | "tapering" | "ends";

export type Range = { low_paise: number; expected_paise: number; high_paise: number };
export type Member = { slot: "a" | "b"; name: string; linked_user_id: number | null; income_paise: number };
export type Household = { id: string; name: string; default_split: SplitMode; default_split_a_bp: number; members: Member[]; shared_with_me: boolean };
export type Plan = { id: string; household_id: string; month: string; income_a_paise: number; income_b_paise: number; buffer_paise: number; note: string };
export type Line = {
  id: string; position: number; name: string; bucket: Bucket; category_id: string | null; owner: Owner; split_mode: SplitMode; split_a_bp: number;
  amount_type: AmountType; amount_paise: number; low_paise: number | null; high_paise: number | null; start_paise: number | null;
  settles_month: string | null; ends_month: string | null; on_card: boolean; note: string;
};
export type Summary = {
  income_paise: number; committed_paise: number; investment_paise: number; spending_paise: number; buffer_paise: number;
  expected_extra_paise: number; safe_extra_paise: number; deficit: boolean;
  a_income_paise: number; b_income_paise: number; a_out_paise: number; b_out_paise: number;
};
export type PlanDetail = { plan: Plan; household: Household; lines: Line[]; summary: Summary };
export type PlanRow = { id: string; month: string; income_paise: number; lines: number; buffer_paise: number };

export const MAX_PAISE = 10_000_000_000; // ₹10 crore, the server's cap
export const MAX_LINES = 200;

export const BUCKETS: { key: Bucket; label: string; hint: string; example: string }[] = [
  { key: "commitment", label: "Commitments", hint: "Rent, EMIs, insurance: fixed by someone else", example: "Rent" },
  { key: "card_dues", label: "Card dues", hint: "Statements falling due. Pays off earlier months, so never add the same purchases again", example: "HDFC statement" },
  { key: "essential", label: "Essentials", hint: "Groceries, fuel, utilities", example: "Groceries" },
  { key: "flexible", label: "Flexible", hint: "Eating out, shopping, fun: the first place to trim", example: "Eating out" },
  { key: "wedding", label: "Wedding", hint: "Kept out of your normal baseline", example: "Wedding shopping" },
  { key: "investment", label: "Investments", hint: "SIPs and goals. Not lifestyle spending", example: "Index fund SIP" },
  { key: "other", label: "Other", hint: "", example: "Gifts" },
];

/** What a line is worth in a month (YYYY-MM): never negative. YYYY-MM strings compare correctly as text. */
export function effectiveIn(l: Line, month: string): Range {
  const flat = (v: number): Range => ({ low_paise: v, expected_paise: v, high_paise: v });
  switch (l.amount_type) {
    case "estimated":
      if (l.low_paise != null && l.high_paise != null) return { low_paise: l.low_paise, expected_paise: l.amount_paise, high_paise: l.high_paise };
      break;
    case "tapering":
      if (l.start_paise != null && l.settles_month != null && month < l.settles_month) {
        return { low_paise: Math.min(l.start_paise, l.amount_paise), expected_paise: l.start_paise, high_paise: Math.max(l.start_paise, l.amount_paise) };
      }
      break;
    case "ends":
      if (l.ends_month != null && month > l.ends_month) return flat(0);
      break;
  }
  return flat(l.amount_paise);
}

/** Splits paise between A and B; B gets the remainder, so nothing is lost to rounding. */
export function split(paise: number, aBp: number): [number, number] {
  const a = Math.trunc((paise * aBp) / 10000);
  return [a, paise - a];
}

/** Partner A's share of a line, in basis points. An income split with no income entered falls back to equal. */
export function aShare(l: Line, p: Pick<Plan, "income_a_paise" | "income_b_paise">): number {
  if (l.owner === "a") return 10000;
  if (l.owner === "b") return 0;
  if (l.split_mode === "custom") return l.split_a_bp;
  if (l.split_mode === "income") {
    const total = p.income_a_paise + p.income_b_paise;
    if (total > 0) return Math.trunc((p.income_a_paise * 10000) / total);
  }
  return 5000;
}

/** One line with its figures worked out for the plan's month. */
export type Row = { line: Line; range: Range; shareA: number; shareB: number };

/** Every line worked out for the plan's month, and the plan's totals. Committed is commitments and card dues; investments are kept apart from spending. */
export function fill(p: Plan, lines: Line[]): { rows: Row[]; summary: Summary } {
  const s: Summary = {
    income_paise: p.income_a_paise + p.income_b_paise, committed_paise: 0, investment_paise: 0, spending_paise: p.buffer_paise, buffer_paise: p.buffer_paise,
    expected_extra_paise: 0, safe_extra_paise: 0, deficit: false,
    a_income_paise: p.income_a_paise, b_income_paise: p.income_b_paise, a_out_paise: 0, b_out_paise: 0,
  };
  let high = p.buffer_paise;
  const rows = lines.map((line) => {
    const range = effectiveIn(line, p.month);
    const [shareA, shareB] = split(range.expected_paise, aShare(line, p));
    s.a_out_paise += shareA;
    s.b_out_paise += shareB;
    high += range.high_paise;
    if (line.bucket === "commitment" || line.bucket === "card_dues") s.committed_paise += range.expected_paise;
    else if (line.bucket === "investment") s.investment_paise += range.expected_paise;
    else s.spending_paise += range.expected_paise;
    return { line, range, shareA, shareB };
  });
  s.a_out_paise += Math.trunc(p.buffer_paise / 2);
  s.b_out_paise += p.buffer_paise - Math.trunc(p.buffer_paise / 2);
  s.expected_extra_paise = s.income_paise - s.committed_paise - s.investment_paise - s.spending_paise;
  s.safe_extra_paise = s.income_paise - high;
  s.deficit = s.expected_extra_paise < 0;
  return { rows, summary: s };
}

export const isMonth = (s: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const bad = (v: number) => !Number.isInteger(v) || v < 0 || v > MAX_PAISE;

/** What is wrong with a line, or "". The same rules as the server's, so a half-typed line waits instead of being rejected. */
export function lineProblem(l: Line): string {
  if (!l.name.trim()) return "Give it a name";
  if (bad(l.amount_paise)) return "Amount is out of range";
  if (l.split_mode === "custom" && (l.split_a_bp < 0 || l.split_a_bp > 10000)) return "Share must be 0 to 100%";
  switch (l.amount_type) {
    case "estimated":
      if (l.low_paise == null || l.high_paise == null) return "An estimate needs a low and a high";
      if (bad(l.low_paise) || bad(l.high_paise) || l.low_paise > l.amount_paise || l.amount_paise > l.high_paise) return "Low, expected and high must be in order";
      break;
    case "tapering":
      if (l.start_paise == null || bad(l.start_paise)) return "Add the starting amount";
      if (!l.settles_month || !isMonth(l.settles_month)) return "Pick the month it settles";
      break;
    case "ends":
      if (!l.ends_month || !isMonth(l.ends_month)) return "Pick the last month";
      break;
  }
  return "";
}

/** The body the server takes for a line: the fields its amount type does not use are dropped. A new line leaves its position out, so the server puts it last. */
export function lineBody(l: Line, withPosition = true) {
  const est = l.amount_type === "estimated", tap = l.amount_type === "tapering";
  return {
    position: withPosition ? l.position : undefined, name: l.name.trim(), bucket: l.bucket, category_id: l.category_id, owner: l.owner, split_mode: l.split_mode, split_a_bp: l.split_a_bp,
    amount_type: l.amount_type, amount_paise: l.amount_paise,
    low_paise: est ? l.low_paise : null, high_paise: est ? l.high_paise : null,
    start_paise: tap ? l.start_paise : null, settles_month: tap ? l.settles_month : null, ends_month: l.amount_type === "ends" ? l.ends_month : null,
    on_card: l.on_card, note: l.note,
  };
}

// ---- months ----------------------------------------------------------------------------------------------------------------------
/** This month in India, as YYYY-MM. */
export function currentMonth(now = new Date()): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" }).format(now); // 2026-12
  return p.slice(0, 7);
}
export function shiftMonth(m: string, n: number): string {
  const [y, mo] = m.split("-").map(Number);
  const t = y * 12 + (mo - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}
export function monthLabel(m: string): string {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
}
