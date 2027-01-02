"use client";

import { useState } from "react";
import { type Dashboard, useMonthly } from "@/lib/api";
import { cn } from "@/lib/cn";
import { inr } from "@/lib/money";
import { Card } from "../molecules/card";
import { EmptyState } from "../molecules/empty-state";
import { Skeleton } from "../molecules/skeleton";

const whole = (paise: number) => inr(Math.round(paise / 100) * 100);

const monthName = (m: string, year = false) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", ...(year && { year: "numeric" }), timeZone: "UTC" });

const LEGEND = (
  <span className="flex items-center gap-4 text-[12px] text-muted">
    <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-primary" />Income</span>
    <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-accent" />Spent</span>
  </span>
);

/** Income against spending, month by month. */
export function MonthlyChart({ className }: { className?: string }) {
  const q = useMonthly();
  const [at, setAt] = useState<number>();
  const all = q.data ?? [];
  // Months before the first record are left off, but never fewer than six are drawn.
  const first = all.findIndex((m) => m.incomePaise || m.spentPaise);
  const months = all.slice(Math.max(Math.min(first < 0 ? all.length : first, all.length - 6), 0));
  const max = Math.max(...months.flatMap((m) => [m.incomePaise, m.spentPaise]), 1);
  const shown = months[at ?? months.length - 1];
  return (
    <Card title="Cash flow" className={cn("flex flex-col", className)} action={LEGEND}>
      {q.error ? <p role="alert" className="text-[13px] text-muted">Monthly figures could not be loaded: {q.error.message}</p>
        : !q.data ? <Skeleton className="h-56 w-full" />
        : first < 0 ? <EmptyState>No income or spending recorded in the last 12 months.</EmptyState> : (
          <>
            <p className="num text-[13px] text-sub" aria-live="polite">
              <b className="font-semibold text-ink">{monthName(shown.month, true)}</b> · Income {inr(shown.incomePaise)} · Spent {inr(shown.spentPaise)}
            </p>
            <div className="mt-4 flex h-52 items-stretch gap-1 sm:gap-2" onPointerLeave={() => setAt(undefined)}>
              {months.map((m, i) => (
                <button key={m.month} type="button" onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onClick={() => setAt(i)}
                  aria-label={`${monthName(m.month, true)}: income ${inr(m.incomePaise)}, spent ${inr(m.spentPaise)}`}
                  className={cn("flex min-w-0 flex-1 flex-col items-center gap-2 rounded-md pt-1 transition-colors", i === at && "bg-hover")}>
                  <span className="flex w-full flex-1 items-end justify-center gap-0.5">
                    <span className="w-2/5 max-w-4 rounded-t-[4px] bg-primary" style={{ height: `${(m.incomePaise / max) * 100}%` }} />
                    <span className="w-2/5 max-w-4 rounded-t-[4px] bg-accent" style={{ height: `${(m.spentPaise / max) * 100}%` }} />
                  </span>
                  <span className="text-[11px] text-muted">{monthName(m.month)}</span>
                </button>
              ))}
            </div>
          </>
        )}
    </Card>
  );
}

const SLICES = ["var(--color-primary)", "var(--color-accent)", "var(--chart-invest)", "#5b74ad", "#b9a98a"];

/** What the period's spending went on: the four biggest categories and the rest. */
export function SpendDonut({ cashflow, className }: { cashflow: Dashboard["cashflow"]; className?: string }) {
  const spend = cashflow.dests.filter((f) => f.tone === "spend" || f.tone === "discretionary").sort((a, b) => b.paise - a.paise);
  const rest = spend.slice(4).reduce((t, f) => t + f.paise, 0);
  const slices = [...spend.slice(0, 4).map((f) => ({ name: f.name, paise: f.paise })), ...(rest > 0 ? [{ name: "Everything else", paise: rest }] : [])];
  const total = slices.reduce((t, s) => t + s.paise, 0);
  let acc = 0;
  // A CSS ring rather than SVG arcs, so the grain can lie over it.
  const ring = slices.map((s, i) => { const from = acc; acc += (s.paise / total) * 100; return `${SLICES[i]} ${from}% ${acc}%`; }).join(", ");
  return (
    <Card title="Spending" className={className}>
      {total === 0 ? <EmptyState>No spending in this period</EmptyState> : (
        <>
          <div className="relative mx-auto size-36">
            <div aria-hidden className="size-full rounded-full [mask:radial-gradient(farthest-side,transparent_76%,#000_77%)]" style={{ background: `var(--grain), conic-gradient(${ring})` }} />
            <div className="num absolute inset-0 grid place-items-center text-[15px] font-semibold">{whole(total)}</div>
          </div>
          <ul className="mt-4 space-y-2 text-[13px]">
            {slices.map((s, i) => (
              <li key={s.name} className="flex items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: SLICES[i] }} />
                <span className="min-w-0 flex-1 truncate text-sub">{s.name}</span>
                <span className="num">{inr(s.paise)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
