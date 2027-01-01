// The couple budget planner's maths, in the browser so totals move as you type. It mirrors ledger-api's internal/module/budgetplan/model.go
// (the server works the same figures out again on every save); change the two together. Money is integer paise, shares are basis points of partner A.

export type Bucket = "commitment" | "essential" | "flexible" | "card_dues" | "investment" | "wedding" | "other";
export type Owner = "a" | "b" | "shared";
export type SplitMode = "equal" | "income" | "custom";
export type AmountType = "fixed" | "estimated" | "tapering" | "ends";

export type Range = { low_paise: number; expected_paise: number; high_paise: number };
export type Member = { slot: "a" | "b"; name: string; linked_user_id: number | null; income_paise: number; salary_account_id: string | null };
export type Account = { id: string; name: string; bank: string; last4: string };
export type Vendor = { id: string; name: string; category_id: string | null };
export type Household = { id: string; name: string; default_split: SplitMode; default_split_a_bp: number; members: Member[]; shared_with_me: boolean };
export type Status = "draft" | "finalised" | "closed";
export type Plan = { id: string; household_id: string; month: string; income_a_paise: number; income_b_paise: number; buffer_paise: number; note: string; status: Status };
export type Line = {
  id: string; position: number; name: string; bucket: Bucket; category_id: string | null; owner: Owner; split_mode: SplitMode; split_a_bp: number;
  amount_type: AmountType; amount_paise: number; low_paise: number | null; high_paise: number | null; start_paise: number | null;
  settles_month: string | null; ends_month: string | null; on_card: boolean; note: string;
  account_id: string | null; vendor_id: string | null;
};
export type Summary = {
  income_paise: number; committed_paise: number; investment_paise: number; spending_paise: number; buffer_paise: number;
  expected_extra_paise: number; safe_extra_paise: number; deficit: boolean;
  a_income_paise: number; b_income_paise: number; a_out_paise: number; b_out_paise: number;
};
export type PlanDetail = { plan: Plan; household: Household; lines: Line[]; summary: Summary };
export type PlanRow = { id: string; month: string; income_paise: number; lines: number; buffer_paise: number };
/** The plan as it stood when its status changed. The first "finalised" one is the baseline. */
export type Revision = { id: string; event: "finalised" | "reopened" | "closed"; created_at: string; snapshot: { income_a_paise: number; income_b_paise: number; buffer_paise: number; lines: Line[]; summary: Summary } };
export type ActualKind = "spend" | "investment" | "wedding";
export type Actuals = { month: string; categories: { category_id: string | null; name: string; kind: ActualKind; paise: number }[]; card_bills_paise: number };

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
export type Row = { line: Line; month: string; range: Range; shareA: number; shareB: number };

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
    return { line, month: p.month, range, shareA, shareB };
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
    on_card: l.on_card, note: l.note, account_id: l.account_id, vendor_id: l.vendor_id,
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

// ---- views -------------------------------------------------------------------------------------------------------------------------
/** Whose figures are on screen: the household, or one partner's share of it. */
export type Who = "household" | "a" | "b";
export type Breakdown = { income: number; committed: number; spending: number; investment: number; buffer: number; allocated: number; remaining: number; safe: number };

/** A row's amount as one person sees it: their share of the expected figure. */
export const shareOf = (r: Row, who: Who) => (who === "a" ? r.shareA : who === "b" ? r.shareB : r.range.expected_paise);
/** The lines that concern a person: their own and the shared ones. */
export const concerns = (l: Line, who: Who) => who === "household" || l.owner === "shared" || l.owner === who;

/** The month's totals for the household or one partner. "spending" includes the buffer; "safe" is what is left if every estimate comes in high. */
export function breakdown(p: Plan, rows: Row[], who: Who): Breakdown {
  const [bufA, bufB] = [Math.trunc(p.buffer_paise / 2), p.buffer_paise - Math.trunc(p.buffer_paise / 2)];
  const buffer = who === "a" ? bufA : who === "b" ? bufB : p.buffer_paise;
  const income = who === "a" ? p.income_a_paise : who === "b" ? p.income_b_paise : p.income_a_paise + p.income_b_paise;
  let committed = 0, investment = 0, spending = buffer, high = buffer;
  for (const r of rows) {
    const v = shareOf(r, who);
    high += who === "household" ? r.range.high_paise : split(r.range.high_paise, aShare(r.line, p))[who === "a" ? 0 : 1];
    if (r.line.bucket === "commitment" || r.line.bucket === "card_dues") committed += v;
    else if (r.line.bucket === "investment") investment += v;
    else spending += v;
  }
  const allocated = committed + spending + investment;
  return { income, committed, spending, investment, buffer, allocated, remaining: income - allocated, safe: income - high };
}

/** Part of a whole as a whole percentage; 0 when there is no whole. */
export const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** How often and how steadily a line is paid. */
export function frequency(l: Line): string {
  if (l.amount_type === "estimated") return "Variable";
  if (l.amount_type === "tapering") return "Tapering";
  if (l.amount_type === "ends") return l.ends_month ? `Until ${monthLabel(l.ends_month)}` : "Ending";
  return "Monthly";
}

/** A line that has ended by this month is worth nothing, so there is no amount to quick-edit. */
export const hasEnded = (l: Line, month: string) => l.amount_type === "ends" && l.ends_month != null && month > l.ends_month;

/** What typing a new amount for this month changes: the figure that month uses, with an estimate's range widened to hold it. */
export function amountPatch(l: Line, month: string, value: number): Partial<Line> {
  if (l.amount_type === "tapering" && l.settles_month != null && month < l.settles_month) return { start_paise: value };
  if (l.amount_type === "estimated") return { amount_paise: value, low_paise: Math.min(l.low_paise ?? value, value), high_paise: Math.max(l.high_paise ?? value, value) };
  return { amount_paise: value };
}

// ---- money flow --------------------------------------------------------------------------------------------------------------------
export const accountLabel = (a: Account) => (a.last4 ? `${a.name} ·${a.last4}` : a.name);
/** Picking a vendor also fills in its category when the line has none. */
export function vendorPatch(l: Line, vendors: Vendor[], id: string): Partial<Line> {
  const category = vendors.find((v) => v.id === id)?.category_id;
  return { vendor_id: id || null, ...(!l.category_id && category ? { category_id: category } : {}) };
}
/** Charged to a credit card: no account pays it now, the card bill does later. A card due is itself that payment. */
export const chargedToCard = (l: Line) => l.on_card && l.bucket !== "card_dues";

export type Pot = { accountId: string; rows: Row[]; salary: number; out: number; move: number };
export type Flow = { pots: Pot[]; unassigned: Row[]; card: Row[]; income: number; buffer: number; toMove: number; unassignedPaise: number; cardPaise: number; left: number };

/**
 * Where the month's cash goes, account by account. An account's move is what its lines need beyond the salary landing in it.
 * left is income less everything an account pays this month (the buffer too); card charges are not in it, as their bill is paid later.
 */
export function moneyFlow(p: Plan, rows: Row[], who: Who, members: Member[]): Flow {
  const b = breakdown(p, rows, who);
  const pots = new Map<string, Pot>();
  const pot = (id: string) => {
    let x = pots.get(id);
    if (!x) pots.set(id, (x = { accountId: id, rows: [], salary: 0, out: 0, move: 0 }));
    return x;
  };
  for (const m of members) {
    if (m.salary_account_id && (who === "household" || who === m.slot)) pot(m.salary_account_id).salary += m.slot === "a" ? p.income_a_paise : p.income_b_paise;
  }
  const unassigned: Row[] = [], card: Row[] = [];
  let unassignedPaise = b.buffer, cardPaise = 0, assigned = 0;
  for (const r of rows) {
    if (!concerns(r.line, who)) continue;
    const v = shareOf(r, who);
    if (chargedToCard(r.line)) { card.push(r); cardPaise += v; }
    else if (!r.line.account_id) { unassigned.push(r); unassignedPaise += v; }
    else { const x = pot(r.line.account_id); x.rows.push(r); x.out += v; assigned += v; }
  }
  let toMove = 0;
  for (const x of pots.values()) { x.move = Math.max(x.out - x.salary, 0); toMove += x.move; }
  // Salary accounts first, then the ones needing the most.
  const sorted = [...pots.values()].sort((x, y) => y.salary - x.salary || y.out - x.out);
  return { pots: sorted, unassigned, card, income: b.income, buffer: b.buffer, toMove, unassignedPaise, cardPaise, left: b.income - assigned - unassignedPaise };
}

// ---- plan against actual -----------------------------------------------------------------------------------------------------------
export type CompareGroup = "spending" | "wedding" | "investment" | "cards";
/** One comparison. actual is null when nothing recorded can be matched to it (a line with no category). */
export type CompareRow = { key: string; group: CompareGroup; label: string; planned: number; actual: number | null; categoryId: string | null };

const UNCATEGORISED = "Uncategorised";

/**
 * Lines and recorded spending side by side. Lines are matched by category; wedding and uncategorised investment lines are pooled
 * against wedding spending and other investing. Card bill payments stand alone, since the purchases they pay for are already counted
 * by category. Every rupee spent lands in exactly one row. The buffer is not a row: nothing recorded belongs to it.
 */
export function compare(rows: Row[], actuals: Actuals, catNames: Map<string, string>): CompareRow[] {
  const out = new Map<string, CompareRow>();
  const at = (key: string, group: CompareGroup, label: string, categoryId: string | null, tracked: boolean) => {
    let r = out.get(key);
    if (!r) out.set(key, (r = { key, group, label, planned: 0, actual: tracked ? 0 : null, categoryId }));
    return r;
  };
  for (const { line: l, range } of rows) {
    const v = range.expected_paise;
    if (l.bucket === "card_dues") at("cards", "cards", "Card bill payments", null, true).planned += v;
    else if (l.bucket === "wedding") at("wedding", "wedding", "Wedding", null, true).planned += v;
    else {
      const group: CompareGroup = l.bucket === "investment" ? "investment" : "spending";
      if (l.category_id) at(`cat:${l.category_id}`, group, catNames.get(l.category_id) ?? l.name, l.category_id, true).planned += v;
      else if (group === "investment") at("investments", group, "Investments", null, true).planned += v;
      else at(`line:${l.id}`, group, l.name, null, false).planned += v;
    }
  }
  for (const c of actuals.categories) {
    const matched = c.category_id ? out.get(`cat:${c.category_id}`) : undefined;
    const r = c.kind === "wedding" ? at("wedding", "wedding", "Wedding", null, true)
      : matched ?? (c.kind === "investment" ? at("investments", "investment", "Investments", null, true)
        : at(`cat:${c.category_id ?? "none"}`, "spending", c.name || UNCATEGORISED, c.category_id, true));
    r.actual = (r.actual ?? 0) + c.paise;
  }
  if (actuals.card_bills_paise > 0) { const r = at("cards", "cards", "Card bill payments", null, true); r.actual = (r.actual ?? 0) + actuals.card_bills_paise; }
  return [...out.values()].sort((x, y) => y.planned - x.planned || (y.actual ?? 0) - (x.actual ?? 0));
}

/** Totals over the rows that can be compared; lines that cannot are summed apart. variance is positive when under plan. */
export function compareTotals(rows: CompareRow[]) {
  let planned = 0, actual = 0, untracked = 0;
  for (const r of rows) {
    if (r.actual === null) untracked += r.planned;
    else { planned += r.planned; actual += r.actual; }
  }
  return { planned, actual, variance: planned - actual, untracked };
}

// ---- export ------------------------------------------------------------------------------------------------------------------------
/** A CSV cell. Text that a spreadsheet would run as a formula is prefixed with a quote mark. */
export function csvCell(v: string | number): string {
  let s = String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** The plan as CSV, amounts in rupees. */
export function planCSV(rows: Row[], names: [string, string], catNames: Map<string, string>, vendorNames = new Map<string, string>(), accountNames = new Map<string, string>()): string {
  const head = ["Item", "Group", "Category", "Owner", "Frequency", "Paid by", "Vendor", "Paid from", "Planned", `${names[0]} share`, `${names[1]} share`, "Note"];
  const body = rows.map(({ line: l, range, shareA, shareB }) => [
    l.name, BUCKETS.find((b) => b.key === l.bucket)!.label, (l.category_id && catNames.get(l.category_id)) || "",
    l.owner === "shared" ? "Shared" : names[l.owner === "a" ? 0 : 1], frequency(l), l.on_card ? "Card" : "Bank account", (l.vendor_id && vendorNames.get(l.vendor_id)) || "", (l.account_id && accountNames.get(l.account_id)) || "",
    range.expected_paise / 100, shareA / 100, shareB / 100, l.note,
  ]);
  return [head, ...body].map((r) => r.map(csvCell).join(",")).join("\r\n");
}
