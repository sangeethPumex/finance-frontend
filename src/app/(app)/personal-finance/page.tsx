"use client";

import { useState } from "react";
import { Plus, SquaresFour } from "@phosphor-icons/react";
import { Button } from "@/components/atoms";
import { Skeleton } from "@/components/molecules";
import { Briefing, Commitments, RecentActivity } from "@/components/organisms/dashboard-activity";
import { MoneyFlow, PeriodStatement, PositionHero, previousRange } from "@/components/organisms/dashboard-overview";
import { ImportStatementButton } from "@/components/organisms/import-statement";
import { PeriodPicker, usePeriod } from "@/components/organisms/period-picker";
import { TransactionDialog } from "@/components/organisms/transaction-dialog";
import { PageLayout } from "@/components/templates";
import { useAccounts, useCopilot, useDashboard } from "@/lib/api";

const PERIOD_NAMES = { month: "This month", last: "Last month", "3m": "Last 3 months", custom: "Your chosen dates" };

/**
 * Where you stand, how the period went, where the money went, what needs you and what it still has to cover, in that order.
 * The period changes only the statement and the money flow. Figures come from the backend.
 */
export default function Home() {
  const p = usePeriod();
  const [adding, setAdding] = useState(false);
  const accounts = useAccounts().data ?? [];
  const now = useDashboard("month", "", ""), chosen = useDashboard(p.period, p.custom.from, p.custom.to);
  const range = previousRange(p.period, p.custom);
  const previous = useDashboard("custom", range?.from ?? "", range?.to ?? "").data;
  const copilot = useCopilot();
  const d = now.data, cashflow = chosen.data?.cashflow;

  return (
    <PageLayout title="Dashboard" icon={SquaresFour} compact error={now.error || chosen.error} action={
      <div className="flex flex-wrap gap-2">
        <Button icon={Plus} onClick={() => setAdding(true)}>Add transaction</Button>
        <ImportStatementButton accounts={accounts} variant="ghost" />
      </div>
    }>
      {!d ? (
        !now.error && (
          <div className="grid gap-6 xl:grid-cols-12" role="status" aria-label="Loading">
            <Skeleton className="h-[300px] xl:col-span-7" />
            <Skeleton className="h-[300px] xl:col-span-5" />
            <Skeleton className="h-96 xl:col-span-12" />
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 items-start gap-x-10 gap-y-8 xl:grid-cols-12 xl:grid-rows-[auto_auto_auto_1fr]">
          <PositionHero position={d.position} copilot={copilot.data} copilotFailed={!!copilot.error} className="xl:col-span-7 xl:self-stretch" />
          <section aria-label="Period summary" className="min-w-0 xl:col-span-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold">Money in and out</h2>
              <PeriodPicker {...p} compact />
            </div>
            {p.incomplete ? <p className="border-t border-ink pt-4 text-[13px] text-muted">Pick a start and end date.</p>
              : <PeriodStatement cashflow={cashflow} previous={previous?.cashflow} range={range} copilot={copilot.data} />}
          </section>
          {!p.incomplete && <div className="min-w-0 xl:col-span-12"><MoneyFlow cashflow={cashflow} label={PERIOD_NAMES[p.period]} /></div>}
          <Briefing d={d} className="xl:col-span-7" />
          <Commitments className="xl:col-span-5 xl:row-span-2" />
          <RecentActivity className="xl:col-span-7" />
        </div>
      )}
      {adding && <TransactionDialog onClose={() => setAdding(false)} />}
    </PageLayout>
  );
}
