"use client";

import { ShieldCheck } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";
import { inr } from "@/lib/money";
import { BUCKETS, breakdown, concerns, percent, shareOf, type Plan, type Row, type Who } from "@/lib/budget-plan";
import { BarRow, Card } from "../molecules";

/** A short labelled amount under the headline. */
function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="eyebrow">{label}</p>
      <p className="num mt-1 text-[20px] font-semibold leading-tight">{value}</p>
    </div>
  );
}

/**
 * The month at a glance, led by the one question that matters: how much is left once everything is accounted for. The safe figure
 * (every estimate comes in high) appears only when it differs.
 */
export function BudgetOverview({ plan, rows, names, who, onPerson, onGroup }: {
  plan: Plan; rows: Row[]; names: [string, string]; who: Who; onPerson: (w: Who) => void; onGroup: () => void;
}) {
  const t = breakdown(plan, rows, who);
  const whole = Math.max(t.income, t.allocated);
  const parts = [
    { label: "Commitments", value: t.committed, shade: "bg-ink" },
    { label: "Planned spending", value: t.spending, shade: "bg-ink/60" },
    { label: "Savings & investments", value: t.investment, shade: "bg-ink/30" },
    { label: t.remaining < 0 ? "Shortfall" : "Unallocated", value: t.remaining, shade: "bg-tint" },
  ];
  const groups = BUCKETS.map((g) => ({ ...g, total: rows.filter((r) => r.line.bucket === g.key && concerns(r.line, who)).reduce((a, r) => a + shareOf(r, who), 0) })).filter((g) => g.total > 0);
  return (
    <div className="space-y-4">
      {t.remaining < 0 && (
        <div role="status" className="border border-loss bg-loss-bg px-5 py-3 text-[13px] text-loss">
          This plan is {inr(-t.remaining)} short even if every estimate lands as expected. Trim a flexible line or move income in.
        </div>
      )}

      <Card padding="md">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div>
            <p className="eyebrow">{t.remaining < 0 ? "Short this month" : "Unallocated cash"}{who !== "household" && ` · ${names[who === "a" ? 0 : 1]}`}</p>
            <p className={cn("num mt-2 text-[40px] font-semibold leading-none tracking-tight sm:text-[52px]", t.remaining < 0 && "text-loss")}>{inr(Math.abs(t.remaining))}</p>
            <p className="mt-2 text-[13px] text-muted">{t.income > 0 ? `${percent(Math.abs(t.remaining), t.income)}% of income` : "No income entered yet"}</p>
            {t.safe !== t.remaining && (
              <p className="mt-3 flex items-start gap-1.5 text-[12px] leading-snug text-sub">
                <ShieldCheck size={15} weight="duotone" className="mt-px shrink-0 text-muted" />
                <span><b className={cn("num", t.safe < 0 ? "text-loss" : "text-ink")}>{inr(t.safe)}</b> if uncertain lines come in high. Allocate only this much more.</span>
              </p>
            )}
            <div className="mt-6 flex flex-wrap gap-x-10 gap-y-3 border-t border-line-soft pt-4">
              <Figure label={who === "household" ? "Combined income" : "Income"} value={inr(t.income)} />
              <Figure label="Total allocated" value={inr(t.allocated)} />
            </div>
          </div>
          <div className="self-center">
            <div className="flex h-3 w-full overflow-hidden rounded-sm bg-tint" role="img" aria-label={parts.map((p) => `${p.label} ${inr(p.value)}`).join(", ")}>
              {parts.slice(0, 3).map((p) => p.value > 0 && <div key={p.label} className={p.shade} style={{ width: `${(p.value / whole) * 100}%` }} />)}
            </div>
            <dl className="mt-3">
              {parts.map((p) => (
                <div key={p.label} className="flex items-center gap-3 border-b border-line-soft py-2.5 text-[13px] last:border-0">
                  <span aria-hidden className={cn("size-2.5 shrink-0 rounded-sm", p.shade, p.shade === "bg-tint" && "border border-strong")} />
                  <dt className="min-w-0 flex-1 truncate text-sub">{p.label}</dt>
                  <dd className="num text-[12px] text-muted">{t.income > 0 && `${percent(p.value, t.income)}%`}</dd>
                  <dd className={cn("num min-w-[6rem] text-right font-semibold", p.value < 0 && "text-loss")}>{inr(p.value)}</dd>
                </div>
              ))}
            </dl>
            {t.buffer > 0 && <p className="mt-2 text-[12px] text-muted">Planned spending includes {inr(t.buffer)} set aside for small spends.</p>}
          </div>
        </div>
      </Card>

      <Card title="Household contributions" padding="md">
        <div className="grid gap-3 sm:grid-cols-2">
          {(["a", "b"] as const).map((slot, i) => {
            const p = breakdown(plan, rows, slot);
            return (
              <button key={slot} type="button" aria-pressed={who === slot} onClick={() => onPerson(who === slot ? "household" : slot)}
                className={cn("border p-4 text-left transition-colors hover:bg-hover", who === slot ? "border-ink" : "border-line")}>
                <span className="flex items-center gap-3">
                  <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-md bg-ink text-[14px] font-semibold text-white">{names[i].slice(0, 1).toUpperCase()}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-semibold">{names[i]}</span>
                    <span className="num block text-[12px] text-muted">{inr(p.income)} income</span>
                  </span>
                </span>
                <span className={cn("num mt-4 block text-[26px] font-semibold leading-none", p.remaining < 0 && "text-loss")}>{inr(p.remaining)}</span>
                <span className="mt-1 block text-[12px] text-muted">{p.remaining < 0 ? "Short" : "Remaining"}</span>
                <span className="mt-3 block h-1 rounded-sm bg-tint"><span className="block h-1 rounded-sm bg-ink" style={{ width: `${Math.min(percent(p.allocated, p.income), 100)}%` }} /></span>
                <span className="num mt-2 flex justify-between gap-2 text-[12px] text-sub">
                  <span>{inr(p.allocated)} allocated</span>
                  {p.income > 0 && <span>{percent(p.allocated, p.income)}% of income</span>}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {groups.length > 0 && (
        <Card title="Where it goes" padding="md" action={<button type="button" onClick={onGroup} className="text-[12px] text-muted underline hover:text-ink">See every line</button>}>
          <div className="space-y-3 text-[13px]">
            {groups.map((g) => <BarRow key={g.key} label={g.label} value={`${inr(g.total)} · ${percent(g.total, t.allocated)}%`} ratio={g.total / groups.reduce((a, x) => Math.max(a, x.total), 1)} />)}
          </div>
        </Card>
      )}
    </div>
  );
}
