"use client";

import { SquaresFour } from "@phosphor-icons/react";
import { PanelSkeleton, StatSkeleton } from "@/components/molecules";
import { AskCard, BalanceHero, ComingUp, LatestTransactions, MonthlyChart, NeedsYou, SpendDonut, StatTiles } from "@/components/organisms/home-panels";
import { PeriodPicker, usePeriod } from "@/components/organisms/period-picker";
import { PageLayout } from "@/components/templates";
import { useBudgets, useCopilot, useDashboard } from "@/lib/api";
import { useWeddingFinance } from "@/lib/wedding-finance";

/** What can I spend, where do I stand and what needs me. The long view is on Reports. Figures come from the backend. */
export default function Home() {
  const p = usePeriod();
  const dash = useDashboard(p.period, p.custom.from, p.custom.to), budgets = useBudgets(), copilot = useCopilot().data;
  const wedding = useWeddingFinance().data;
  const d = dash.data;
  const overBudget = (budgets.data ?? []).filter((b) => b.level !== "ok").length;

  return (
    <PageLayout title="Dashboard" icon={SquaresFour} action={<PeriodPicker {...p} />} error={dash.error}>
      {!d ? p.incomplete ? <p className="text-[13px] text-muted">Pick a start and end date.</p> : (
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <StatSkeleton key={i} />)}</div>
          <PanelSkeleton />
        </div>
      ) : (
        // On a phone the order is balance, needs you, coming up, then the rest.
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-12">
          <BalanceHero position={d.position} copilot={copilot} className="order-1 xl:col-span-5" />
          <div className="order-4 grid grid-cols-2 gap-4 xl:order-2 xl:col-span-7"><StatTiles d={d} copilot={copilot} /></div>
          <MonthlyChart flow={d.cashflow} className="order-5 lg:col-span-2 xl:order-3 xl:col-span-8" />
          <NeedsYou d={d} copilot={copilot} overBudget={overBudget} wedding={wedding} className="order-2 xl:order-4 xl:col-span-4" />
          <LatestTransactions className="order-6 lg:col-span-2 xl:order-5 xl:col-span-5" />
          <SpendDonut linked cashflow={d.cashflow} className="order-7 xl:order-6 xl:col-span-3" />
          <ComingUp d={d} copilot={copilot} className="order-3 xl:order-7 xl:col-span-4" />
          <AskCard className="order-8 lg:col-span-2 xl:col-span-12" />
        </div>
      )}
    </PageLayout>
  );
}
