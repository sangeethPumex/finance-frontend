"use client";

import { useEffect, useState } from "react";
import { ChartLine } from "@phosphor-icons/react";
import { PanelSkeleton, Tabs } from "@/components/molecules";
import { AccountBalances, CashflowPanel, NetWorthChart, PositionPanel, SpendingHeatmap } from "@/components/organisms";
import { MonthlyChart, SpendDonut } from "@/components/organisms/home-panels";
import { PeriodPicker, usePeriod } from "@/components/organisms/period-picker";
import { PageLayout } from "@/components/templates";
import { type Dashboard, useAccounts, useDashboard } from "@/lib/api";
import { cn } from "@/lib/cn";
import { inr } from "@/lib/money";

const TABS = [{ value: "flow", label: "Money flow" }, { value: "spending", label: "Spending" }, { value: "worth", label: "Net worth" }] as const;
type Tab = (typeof TABS)[number]["value"];

/** The period in four figures, as one ruled strip. */
function Totals({ c }: { c: Dashboard["cashflow"] }) {
  const items = [
    { label: "Income", value: inr(c.incomePaise), mark: "bg-primary" },
    { label: "Spent", value: inr(c.spentPaise), mark: "bg-accent" },
    { label: "Invested", value: inr(c.investedPaise), mark: "bg-[var(--chart-invest)]" },
    { label: "Net cash", value: `${c.netPaise > 0 ? "+" : ""}${inr(c.netPaise)}`, mark: c.netPaise < 0 ? "bg-loss" : "bg-gain" },
  ];
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-4">
      {items.map((i) => (
        <div key={i.label} className="min-w-0 bg-surface p-4">
          <dt className="flex items-center gap-2 text-[13px] text-muted"><span className={cn("size-2.5 shrink-0 rounded-full", i.mark)} aria-hidden />{i.label}</dt>
          <dd className="num mt-1 break-words text-[22px] font-semibold leading-tight">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The long view, one question per tab: where money went, what it was spent on and how worth has moved. */
export default function Reports() {
  const [tab, setTab] = useState<Tab>("flow");
  // Links from the dashboard arrive as /reports?tab=worth.
  useEffect(() => { const t = new URLSearchParams(window.location.search).get("tab"); if (TABS.some((x) => x.value === t)) setTab(t as Tab); }, []);
  const pick = (t: Tab) => { setTab(t); window.history.replaceState(null, "", `/reports?tab=${t}`); };
  const p = usePeriod();
  const dash = useDashboard(p.period, p.custom.from, p.custom.to), accounts = useAccounts();
  const d = dash.data;
  const waiting = p.incomplete ? <p className="text-[13px] text-muted">Pick a start and end date.</p> : <PanelSkeleton />;
  return (
    <PageLayout title="Reports" icon={ChartLine} error={dash.error || accounts.error}>
      {/* The period applies to money flow and spending; net worth has its own range. */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs<Tab> value={tab} onChange={pick} items={[...TABS]} />
        {tab !== "worth" && <PeriodPicker {...p} />}
      </div>
      <div className="space-y-4">
        {tab === "flow" && (d ? <><Totals c={d.cashflow} /><CashflowPanel cashflow={d.cashflow} loading={false} /></> : waiting)}
        {tab === "spending" && (
          <>
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[2fr_1fr]">
              <MonthlyChart />
              {d ? <SpendDonut cashflow={d.cashflow} /> : waiting}
            </div>
            <SpendingHeatmap />
          </>
        )}
        {tab === "worth" && (
          <>
            <div className="overflow-hidden rounded-lg border border-line bg-surface"><NetWorthChart /></div>
            {d ? <PositionPanel p={d.position} /> : waiting}
            <AccountBalances accounts={accounts.data ?? []} />
          </>
        )}
      </div>
    </PageLayout>
  );
}
