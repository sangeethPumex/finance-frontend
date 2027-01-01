// Run: node --experimental-strip-types src/lib/budget-plan.test.mjs   (the same cases as ledger-api's budgetplan/model_test.go)
import assert from "node:assert/strict";
import { amountPatch, aShare, breakdown, compare, compareTotals, moneyFlow, vendorPatch, concerns, csvCell, currentMonth, frequency, hasEnded, percent, planCSV, effectiveIn, fill, isMonth, lineBody, lineProblem, monthLabel, shiftMonth, split } from "./budget-plan.ts";

const line = (o) => ({ id: "x", position: 0, name: "L", bucket: "flexible", category_id: null, owner: "shared", split_mode: "equal", split_a_bp: 5000,
  amount_type: "fixed", amount_paise: 0, low_paise: null, high_paise: null, start_paise: null, settles_month: null, ends_month: null, on_card: false, note: "", account_id: null, vendor_id: null, ...o });
const R = (low, expected, high) => ({ low_paise: low, expected_paise: expected, high_paise: high });

// What a line is worth in a month
const wedding = line({ amount_type: "tapering", amount_paise: 0, start_paise: 8000000, settles_month: "2027-02" });
const card = line({ amount_type: "estimated", amount_paise: 2000000, low_paise: 1000000, high_paise: 3500000 });
const ends = line({ amount_type: "ends", amount_paise: 250000, ends_month: "2027-01" });
assert.deepEqual(effectiveIn(line({ amount_paise: 1157800 }), "2027-03"), R(1157800, 1157800, 1157800));
assert.deepEqual(effectiveIn(card, "2027-01"), R(1000000, 2000000, 3500000));
assert.deepEqual(effectiveIn(wedding, "2027-01"), R(0, 8000000, 8000000));
assert.deepEqual(effectiveIn(wedding, "2027-02"), R(0, 0, 0));
assert.deepEqual(effectiveIn(line({ amount_type: "tapering", amount_paise: 500000, start_paise: 100000, settles_month: "2027-02" }), "2027-01"), R(100000, 100000, 500000));
assert.deepEqual(effectiveIn(ends, "2027-01"), R(250000, 250000, 250000));
assert.deepEqual(effectiveIn(ends, "2027-02"), R(0, 0, 0));

// Splits lose no paise, and the odd one lands on B
for (const p of [0, 1, 7, 99999, 1157801, 10_000_000_000]) for (const bp of [0, 1, 3333, 5000, 6667, 10000]) {
  const [a, b] = split(p, bp);
  assert.ok(a + b === p && a >= 0 && b >= 0, `${p} ${bp}`);
}
assert.deepEqual(split(10001, 5000), [5000, 5001]);

// Shared lines: equal, by income, custom; owned lines; no income falls back to equal
const plan = { id: "p", household_id: "h", month: "2027-01", income_a_paise: 6000000, income_b_paise: 4000000, buffer_paise: 0, note: "" };
const shared = (mode, bp) => line({ bucket: "commitment", split_mode: mode, split_a_bp: bp, amount_paise: 1000000 });
const shares = (l, p = plan) => { const { rows } = fill(p, [l]); return [rows[0].shareA, rows[0].shareB]; };
assert.deepEqual(shares(shared("equal", 5000)), [500000, 500000]);
assert.deepEqual(shares(shared("income", 5000)), [600000, 400000]);
assert.deepEqual(shares(shared("custom", 7000)), [700000, 300000]);
assert.deepEqual(shares(line({ owner: "a", amount_paise: 1000000 })), [1000000, 0]);
assert.deepEqual(shares(line({ owner: "b", amount_paise: 1000000 })), [0, 1000000]);
assert.equal(aShare(shared("income", 5000), { income_a_paise: 0, income_b_paise: 0 }), 5000);

// Totals: the same plan as the server's TestFillTotals
const plan2 = { ...plan, income_a_paise: 7000000, income_b_paise: 3000000, buffer_paise: 100000 };
const lines = [
  line({ bucket: "commitment", amount_paise: 1600000 }),
  line({ bucket: "investment", owner: "a", amount_paise: 400000 }),
  line({ bucket: "card_dues", owner: "a", amount_type: "estimated", amount_paise: 2000000, low_paise: 1000000, high_paise: 3500000 }),
  line({ bucket: "wedding", amount_type: "tapering", amount_paise: 0, start_paise: 1500000, settles_month: "2027-02" }),
  line({ bucket: "flexible", owner: "b", amount_paise: 300000 }),
];
const { summary: s } = fill(plan2, lines);
assert.equal(s.income_paise, 10000000);
assert.equal(s.committed_paise, 3600000);
assert.equal(s.investment_paise, 400000);
assert.equal(s.spending_paise, 1900000);
assert.equal(s.expected_extra_paise, 4100000);
assert.equal(s.safe_extra_paise, 10000000 - (1600000 + 400000 + 3500000 + 1500000 + 300000 + 100000));
assert.ok(s.safe_extra_paise < s.expected_extra_paise);
assert.equal(s.a_out_paise + s.b_out_paise, s.committed_paise + s.investment_paise + s.spending_paise);
assert.equal(s.deficit, false);
assert.deepEqual(fill({ ...plan, income_a_paise: 0, income_b_paise: 0 }, []).summary.expected_extra_paise, 0);
const short = fill({ ...plan, income_a_paise: 100000, income_b_paise: 0 }, [line({ bucket: "commitment", owner: "a", amount_paise: 300000 })]).summary;
assert.ok(short.deficit && short.expected_extra_paise === -200000);

// Validation mirrors the server's
assert.equal(lineProblem(line({ amount_paise: 5 })), "");
assert.match(lineProblem(line({ name: " " })), /name/);
assert.match(lineProblem(line({ amount_paise: -1 })), /range/);
assert.match(lineProblem(line({ amount_paise: 1.5 })), /range/);
assert.match(lineProblem(line({ amount_type: "estimated" })), /low and a high/);
assert.match(lineProblem(line({ amount_type: "estimated", amount_paise: 100, low_paise: 200, high_paise: 300 })), /order/);
assert.equal(lineProblem(line({ amount_type: "estimated", amount_paise: 200, low_paise: 100, high_paise: 300 })), "");
assert.match(lineProblem(line({ amount_type: "tapering", start_paise: 5 })), /month/);
assert.match(lineProblem(line({ amount_type: "tapering", settles_month: "2027-02" })), /starting/);
assert.match(lineProblem(line({ amount_type: "ends" })), /last month/);
assert.equal(lineProblem(line({ amount_type: "ends", ends_month: "2027-01" })), "");

// The body keeps only what its amount type uses
assert.deepEqual(lineBody(line({ amount_paise: 5, low_paise: 1, start_paise: 2, ends_month: "2027-01", name: " Rent " })),
  { position: 0, name: "Rent", bucket: "flexible", category_id: null, owner: "shared", split_mode: "equal", split_a_bp: 5000, amount_type: "fixed", amount_paise: 5,
    low_paise: null, high_paise: null, start_paise: null, settles_month: null, ends_month: null, on_card: false, note: "", account_id: null, vendor_id: null });

// Months
assert.ok(isMonth("2027-01") && !isMonth("2027-13") && !isMonth("2027-1") && !isMonth("Jan"));
assert.equal(shiftMonth("2026-12", 1), "2027-01");
assert.equal(shiftMonth("2027-01", -1), "2026-12");
assert.equal(shiftMonth("2027-01", 14), "2028-03");
assert.equal(monthLabel("2027-01"), "January 2027");
assert.equal(currentMonth(new Date("2026-12-31T20:00:00Z")), "2027-01"); // already 1:30am on 1 Jan in India
assert.equal(currentMonth(new Date("2026-12-26T10:00:00Z")), "2026-12");
// Per person: the two breakdowns add up to the household's, which matches the server's summary
const filled = fill(plan2, lines.map((l, i) => ({ ...l, id: String(i) })));
const [h, pa, pb] = ["household", "a", "b"].map((w) => breakdown(plan2, filled.rows, w));
assert.equal(h.remaining, filled.summary.expected_extra_paise);
assert.equal(h.safe, filled.summary.safe_extra_paise);
assert.equal(h.committed, filled.summary.committed_paise);
for (const k of ["income", "committed", "spending", "investment", "allocated", "remaining", "safe"]) assert.equal(pa[k] + pb[k], h[k], k);
assert.ok(concerns(lines[0], "b") && concerns(lines[4], "b") && !concerns(lines[4], "a"));
assert.equal(percent(63220, 114920), 55);
assert.equal(percent(1, 0), 0);

// Quick edit changes the figure the month uses, and keeps the line valid
assert.deepEqual(amountPatch(line({}), "2027-01", 5), { amount_paise: 5 });
assert.deepEqual(amountPatch(wedding, "2027-01", 5), { start_paise: 5 });
assert.deepEqual(amountPatch(wedding, "2027-02", 5), { amount_paise: 5 });
assert.equal(lineProblem({ ...card, ...amountPatch(card, "2027-01", 9000000) }), "");
assert.equal(lineProblem({ ...card, ...amountPatch(card, "2027-01", 1) }), "");
assert.ok(hasEnded(ends, "2027-02") && !hasEnded(ends, "2027-01"));
assert.equal(frequency(ends), "Until January 2027");

// Plan against actual: by category, pools for wedding and SIPs, card bills apart, nothing spent is lost or counted twice
const cmpRows = fill(plan, [
  line({ id: "1", name: "Groceries", bucket: "essential", category_id: "g", amount_paise: 600000 }),
  line({ id: "2", name: "Top-up", bucket: "essential", category_id: "g", amount_paise: 100000 }),
  line({ id: "3", name: "Car loan", bucket: "commitment", amount_paise: 1170000 }),
  line({ id: "4", name: "SIP", bucket: "investment", amount_paise: 1500000 }),
  line({ id: "5", name: "Statement", bucket: "card_dues", amount_paise: 900000 }),
]).rows;
const actuals = { month: "2027-01", card_bills_paise: 800000, categories: [
  { category_id: "g", name: "Groceries", kind: "spend", paise: 420000 },
  { category_id: "g", name: "Groceries", kind: "wedding", paise: 7000 },
  { category_id: "m", name: "Mutual funds", kind: "investment", paise: 1500000 },
  { category_id: null, name: "", kind: "spend", paise: 5000 },
] };
const cmp = compare(cmpRows, actuals, new Map([["g", "Groceries"]]));
const by = Object.fromEntries(cmp.map((r) => [r.key, [r.planned, r.actual]]));
assert.deepEqual(by, { "cat:g": [700000, 420000], "line:3": [1170000, null], investments: [1500000, 1500000], cards: [900000, 800000], wedding: [0, 7000], "cat:none": [0, 5000] });
assert.deepEqual(compareTotals(cmp), { planned: 3100000, actual: 2732000, variance: 368000, untracked: 1170000 });

// CSV: quoted where needed, and formulas disarmed
assert.equal(csvCell('a,"b"'), '"a,""b"""');
assert.equal(csvCell("=SUM(A1)"), "'=SUM(A1)");
assert.equal(csvCell(-5), "-5");
assert.equal(planCSV(cmpRows.slice(0, 1), ["S", "P"], new Map([["g", "Groceries"]])).split("\r\n")[1], "Groceries,Essentials,Groceries,Shared,Monthly,Bank account,,,6000,3000,3000,");
// Money flow: salary in, what each account pays, what to move; card charges are not paid by an account
{
  const p = { id: "p", household_id: "h", month: "2027-01", income_a_paise: 100000_00, income_b_paise: 0, buffer_paise: 500_00, note: "" };
  const members = [{ slot: "a", salary_account_id: "sal" }, { slot: "b", salary_account_id: null }];
  const { rows } = fill(p, [
    line({ id: "rent", bucket: "commitment", account_id: "sal", amount_paise: 20000_00 }),
    line({ id: "food", account_id: "groc", amount_paise: 10000_00 }),
    line({ id: "shop", on_card: true, account_id: "groc", amount_paise: 3000_00 }),
    line({ id: "bill", bucket: "card_dues", on_card: true, account_id: "sal", amount_paise: 15000_00 }),
    line({ id: "gift", amount_paise: 1000_00 }),
  ]);
  const f = moneyFlow(p, rows, "household", members);
  assert.deepEqual(f.pots.map((x) => [x.accountId, x.salary, x.out, x.move]), [["sal", 100000_00, 35000_00, 0], ["groc", 0, 10000_00, 10000_00]]);
  assert.deepEqual([f.toMove, f.unassignedPaise, f.cardPaise, f.left], [10000_00, 1500_00, 3000_00, 53500_00]);
  assert.deepEqual(f.card.map((r) => r.line.id), ["shop"]);
  // One partner: their share of shared lines, and only their own salary
  const b = moneyFlow(p, rows, "b", members);
  assert.deepEqual(b.pots.map((x) => [x.accountId, x.salary, x.move]), [["sal", 0, 17500_00], ["groc", 0, 5000_00]]);
  const vendors = [{ id: "v", name: "Store", category_id: "c" }];
  assert.deepEqual(vendorPatch(line({}), vendors, "v"), { vendor_id: "v", category_id: "c" });
  assert.deepEqual(vendorPatch(line({ category_id: "mine" }), vendors, "v"), { vendor_id: "v" });
  assert.deepEqual(vendorPatch(line({}), vendors, ""), { vendor_id: null });
}

console.log("budget-plan ok");
