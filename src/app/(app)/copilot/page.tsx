"use client";

import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Clock, Compass } from "@phosphor-icons/react";
import { Card, PanelSkeleton, Tabs } from "@/components/molecules";
import { AnomalyList, CardAdviceCard, HabitsCard, InflationCard, MoversCard, NowCard, NudgeInbox, PaceCard, PurchaseCheck, PushCard, RecurringList, RunwayPanel, TopVendorsCard, WantsList, WeekAhead, WeekdayBars } from "@/components/organisms";
import { PageLayout } from "@/components/templates";
import { useCopilot, useCopilotWants, useDashboard, useInsights, useMandates, useNudges } from "@/lib/api";

const TABS = [{ value: "today", label: "Today" }, { value: "spending", label: "Spending" }] as const;
type Tab = (typeof TABS)[number]["value"];

/** What to do now (Today) and what the last months say (Spending). Every number comes from the backend; nothing here is calculated. */
export default function Copilot() {
  return <Suspense><CopilotPage /></Suspense>;
}

function CopilotPage() {
  const params = useSearchParams(), router = useRouter(), path = usePathname();
  const tab: Tab = params.get("tab") === "spending" ? "spending" : "today";
  const q = useCopilot(), o = q.data;
  return (
    <PageLayout title="Copilot" icon={Compass} description="What to do now, and what your spending is telling you" error={q.error}>
      {o ? <NowCard o={o} /> : <PanelSkeleton />}
      <Tabs className="mt-6" value={tab} items={[...TABS]} onChange={(t) => router.replace(t === "today" ? path : `${path}?tab=${t}`, { scroll: false })} />
      <div className="mt-4">{tab === "today" ? <Today o={o} /> : <Spending />}</div>
    </PageLayout>
  );
}

function Today({ o }: { o: ReturnType<typeof useCopilot>["data"] }) {
  const inbox = useNudges(), wants = useCopilotWants(), d = useDashboard("month", "", "").data;
  // The top nudge is already in the Now card; do not say it twice.
  const shown = inbox.data && { ...inbox.data, active: inbox.data.active.filter((n) => n.id !== o?.top?.id) };
  return (
    <>
      <PurchaseCheck />
      {d && <RunwayPanel className="mt-4" cashPaise={d.position.cashPaise} worthPaise={d.position.netWorthPaise} burnPaise={d.upcoming.stopBurnPaise} netPaise={d.upcoming.monthlyNetPaise} />}
      <div className="mt-4 grid items-start gap-4 xl:grid-cols-2">
        <div className="space-y-4">
          {shown ? <NudgeInbox inbox={shown} /> : <PanelSkeleton />}
          <WantsList items={wants.data ?? []} />
        </div>
        <div className="space-y-4">
          {o && <WeekAhead w={o.week} />}
          {o && <HabitsCard o={o} />}
          {o && <CardAdviceCard items={o.cardAdvice} />}
        </div>
      </div>
      <div className="mt-4"><PushCard /></div>
    </>
  );
}

function Spending() {
  const q = useInsights(), d = q.data, mandates = useMandates().data;
  // A detected charge counts as tracked when a mandate has a similar name (either contains the other).
  const tracked = (name: string) => (mandates?.items ?? []).some((m) => { const a = m.name.toLowerCase(), b = name.toLowerCase(); return a.includes(b) || b.includes(a); });
  if (q.error) return <p role="alert" className="text-[13px] text-ink underline decoration-dotted underline-offset-2">{q.error.message}</p>;
  if (!d) return <PanelSkeleton />;
  return (
    <div className="space-y-4">
      <PaceCard pace={d.pace} />
      <div className="grid gap-4 xl:grid-cols-2">
        <MoversCard items={d.movers} />
        <TopVendorsCard items={d.top_vendors} total={d.pace.month_paise} />
      </div>
      {d.inflation && <InflationCard data={d.inflation} />}
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <AnomalyList items={d.anomalies} />
        <RecurringList items={d.recurring} monthlyPaise={d.monthly_paise} tracked={tracked} />
      </div>
      <Card title="When you spend" icon={Clock}><WeekdayBars patterns={d.patterns} /></Card>
    </div>
  );
}
