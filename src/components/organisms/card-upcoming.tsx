"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import type { Card } from "@/lib/api";
import type { Exposure } from "@/lib/card-insights";
import { shortDate } from "@/lib/dates";
import { inr } from "@/lib/money";
import { Button } from "../atoms";
import { RecordPaymentDialog } from "./record-payment-dialog";

const when = (days: number) => (days < 0 ? `Overdue by ${-days} day${days === -1 ? "" : "s"}` : days === 0 ? "Due today" : days === 1 ? "Due tomorrow" : `Due in ${days} days`);
const URGENCY = { overdue: "text-critical", soon: "text-attention", later: "text-secondary" } as const;

/** What to pay, soonest first. Urgency is a colour on the countdown only: no row is tinted. */
export function UpcomingPayments({ x }: { x: Exposure }) {
  const [paying, setPaying] = useState<Card>();
  return (
    <section className="flex h-full flex-col border border-line bg-surface">
      <div className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <h2 className="text-[18px] font-semibold">Upcoming payments</h2>
        {x.dues.length > 0 && <span className="text-[13px] text-muted">{x.dues.length} unpaid</span>}
      </div>
      {x.dues.length === 0 ? (
        <p className="px-4 py-8 text-[14px] text-muted sm:px-5">{x.missing.length + x.stale.length > 0 ? "No payment is known to be due. Upload the missing statements to be sure." : "Every statement is paid. Nothing is waiting."}</p>
      ) : (
        <>
          <div className="px-4 pt-4 sm:px-5"><div className="num text-[32px] font-semibold leading-none tracking-tight">{inr(x.owing)}</div><div className="mt-1.5 text-[13px] text-muted">Total across {x.dues.length} statement{x.dues.length === 1 ? "" : "s"}</div></div>
          <ul className="mt-3 divide-y divide-line-soft border-t border-line-soft">
            {x.dues.map(({ card: c, st, level }) => (
              <li key={c.id} className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
                <span aria-hidden className="mt-0.5 grid size-8 shrink-0 place-items-center bg-tint text-[13px] font-semibold text-sub">{(c.bank || c.name).charAt(0).toUpperCase()}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium">{c.name}</span>
                  {st.min_due_paise > 0 && <span className="num block text-[12px] text-muted">Minimum due: {inr(st.min_due_paise)}</span>}
                  <span className={cn("mt-1 block text-[12px] font-medium", URGENCY[level])}>{when(st.days_to_due)} · {shortDate(st.due_date)}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className="num text-[20px] font-semibold leading-tight">{inr(st.unpaid_paise)}</span>
                  <Button size="sm" variant="ghost" onClick={() => setPaying(c)}>Record payment</Button>
                </span>
              </li>
            ))}
          </ul>
          {x.month.length > 0 && (
            <dl className="mt-auto flex flex-wrap gap-x-6 gap-y-1 border-t border-line bg-tint/50 px-4 py-3 text-[13px] sm:px-5">
              {x.month.map((m) => <div key={m.key} className="flex gap-2"><dt className="text-muted">{m.label}</dt><dd className="num font-medium">{inr(m.paise)}</dd></div>)}
            </dl>
          )}
        </>
      )}
      {paying && <RecordPaymentDialog card={paying} onClose={() => setPaying(undefined)} />}
    </section>
  );
}
