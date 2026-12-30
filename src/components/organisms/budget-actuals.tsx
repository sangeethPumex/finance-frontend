"use client";

import { cn } from "@/lib/cn";
import { inr } from "@/lib/money";
import { compareTotals, percent, type CompareGroup, type CompareRow } from "@/lib/budget-plan";
import { Card, StatCard } from "../molecules";

const GROUPS: { key: CompareGroup; title: string }[] = [
  { key: "spending", title: "Spending" },
  { key: "wedding", title: "Wedding" },
  { key: "investment", title: "Savings & investments" },
  { key: "cards", title: "Card bills" },
];

const signed = (v: number) => (v > 0 ? `+${inr(v)}` : v < 0 ? `-${inr(-v)}` : inr(0));

/** How a row stands, in words, so colour is never the only signal. Putting more into savings is not overspending. */
function status(r: CompareRow): { text: string; tone: "" | "text-loss" | "text-gain" } {
  if (r.actual === null) return { text: "Not tracked: add a category", tone: "" };
  const left = r.planned - r.actual;
  if (r.group === "investment") return { text: left > 0 ? `${inr(left)} still to invest` : left < 0 ? `${inr(-left)} more than planned` : "Done", tone: left <= 0 ? "text-gain" : "" };
  // A card bill pays for purchases already counted, so paying one that was not planned is not overspending.
  if (r.planned === 0) return r.group === "cards" ? { text: "Not in the plan", tone: "" } : { text: "No allocation", tone: "text-loss" };
  if (left < 0) return { text: `${inr(-left)} over budget`, tone: "text-loss" };
  return { text: left === 0 ? "Fully used" : `${inr(left)} remaining`, tone: "" };
}

/** Planned allocations against what was actually recorded. original holds the plan first finalised, by row key. */
export function BudgetActuals({ rows: all, original, ownerName, personView }: { rows: CompareRow[]; original: Map<string, number> | null; ownerName: string; personView: boolean }) {
  const rows = all.filter((r) => r.planned !== 0 || r.actual !== 0); // nothing planned and nothing spent says nothing
  // Card bills and savings are not spending, so the headline leaves them out; each has its own block below.
  const t = compareTotals(rows.filter((r) => r.group === "spending" || r.group === "wedding"));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 md:gap-4">
        <StatCard label="Planned spending" value={inr(t.planned)} sub={t.untracked > 0 ? `${inr(t.untracked)} more cannot be tracked` : "Lines that can be tracked"} />
        <StatCard label="Spent so far" value={inr(t.actual)} sub="Includes spending with no allocation" />
        <StatCard label={t.variance < 0 ? "Over plan" : "Left to spend"} value={inr(Math.abs(t.variance))} tone={t.variance < 0 ? "bad" : "good"} sub={t.planned > 0 ? `${percent(t.actual, t.planned)}% of plan used` : "Nothing planned yet"} />
      </div>
      <p className="text-[12px] text-muted">
        Actuals come from {ownerName}&apos;s recorded transactions.{personView && " They cannot be split between partners, so this view shows the whole household."} Card bill
        payments are shown on their own: the purchases they pay for are already counted by category.
      </p>

      {GROUPS.map((g) => {
        const list = rows.filter((r) => r.group === g.key);
        if (!list.length) return null;
        return (
          <Card key={g.key} title={g.title} padding="none">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px] text-sub">
                <thead>
                  <tr className="border-b border-line text-muted">
                    <th className="px-4 py-2 font-medium sm:px-6">Category</th>
                    <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">Planned</th>
                    <th className="px-3 py-2 text-right font-medium">Actual</th>
                    <th className="px-4 py-2 text-right font-medium sm:px-6">Variance</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((r) => {
                    const s = status(r), was = original?.get(r.key);
                    const variance = r.actual === null ? null : r.planned - r.actual;
                    return (
                      <tr key={r.key} className="border-b border-line-soft last:border-0 hover:bg-hover">
                        <td className="w-full px-4 py-3 sm:px-6">
                          <span className="font-medium text-ink">{r.label}</span>
                          {r.actual !== null && r.planned > 0 && (
                            <span className="mt-1.5 block h-1 max-w-[20rem] rounded-sm bg-tint">
                              <span className={cn("block h-1 rounded-sm", s.tone === "text-loss" ? "bg-loss" : "bg-ink")} style={{ width: `${Math.min(percent(r.actual, r.planned), 100)}%` }} />
                            </span>
                          )}
                          <span className={cn("num mt-1 block text-[11px]", s.tone || "text-muted")}>{s.text}</span>
                        </td>
                        <td className="num hidden whitespace-nowrap px-3 text-right sm:table-cell">
                          {inr(r.planned)}
                          {was !== undefined && was !== r.planned && <span className="block text-[11px] text-faint">first {inr(was)}</span>}
                        </td>
                        <td className="num whitespace-nowrap px-3 text-right font-semibold text-ink">
                          {r.actual === null ? <span className="font-normal text-faint">—</span> : inr(r.actual)}
                          <span className="block text-[11px] font-normal text-faint sm:hidden">of {inr(r.planned)}</span>
                        </td>
                        <td className={cn("num whitespace-nowrap px-4 text-right sm:px-6", variance !== null && variance < 0 && (g.key === "spending" || g.key === "wedding") && "text-loss")}>
                          {variance === null ? <span className="text-faint">—</span> : signed(variance)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        );
      })}
      {rows.length === 0 && <p className="text-[13px] text-muted">Nothing planned or recorded for this month yet.</p>}
    </div>
  );
}
