"use client";

import { ChartLine } from "@phosphor-icons/react";
import { PanelSkeleton } from "@/components/molecules";
import { AccountBalances, CashflowPanel, NetWorthChart, PositionPanel, SpendingHeatmap } from "@/components/organisms";
import { PeriodPicker, usePeriod } from "@/components/organisms/period-picker";
import { PageLayout } from "@/components/templates";
import { useAccounts, useDashboard } from "@/lib/api";

/** The long view: where money went, how worth has moved and every day's spending. */
export default function Reports() {
  const p = usePeriod();
  const dash = useDashboard(p.period, p.custom.from, p.custom.to), accounts = useAccounts();
  const d = dash.data;
  return (
    <PageLayout title="Reports" icon={ChartLine} action={<PeriodPicker {...p} />} error={dash.error || accounts.error}>
      <div className="space-y-4">
        {d ? <CashflowPanel cashflow={d.cashflow} loading={false} /> : p.incomplete ? <p className="text-[13px] text-muted">Pick a start and end date.</p> : <PanelSkeleton />}
        <div className="overflow-hidden rounded-lg border border-line bg-surface"><NetWorthChart /></div>
        {d && <PositionPanel p={d.position} />}
        <AccountBalances accounts={accounts.data ?? []} />
        <SpendingHeatmap />
      </div>
    </PageLayout>
  );
}
