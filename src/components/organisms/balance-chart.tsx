"use client";

import { ChartLineUp } from "@phosphor-icons/react";
import { Card } from "@/components/molecules";
import { useSnapshots } from "@/lib/api";
import { AccountBalanceChart } from "./account-balance-chart";

/** Total across all bank accounts, day by day since the statements began (1 June 2026), from the daily snapshots. */
export function BalanceChart() {
  const q = useSnapshots("2026-06-01");
  const series = (q.data ?? []).map((s) => ({ date: s.date, paise: s.cashPaise }));
  return (
    <Card title="Balance across accounts" icon={ChartLineUp} className="mb-6">
      {q.error ? <p className="text-[13px] text-muted">{q.error.message}</p> : q.isLoading ? <p className="text-[13px] text-muted">Loading…</p> : <AccountBalanceChart series={series} />}
    </Card>
  );
}
