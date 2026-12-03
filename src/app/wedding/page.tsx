"use client";

import { Heart } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { Badge } from "@/components/atoms";
import { BarRow, Card, EmptyState, ListRow, Meter, PanelSkeleton, RowList, StatCard, StatSkeleton } from "@/components/molecules";
import { PageLayout } from "@/components/templates";
import { type PlannerDashboard, type PlannerEvent, usePlannerDashboard } from "@/lib/api";
import { inr } from "@/lib/money";

const IST = "Asia/Kolkata";
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: IST });
const EVENTS = ["wedding", "reception"] as const;

/** The moment an event starts: its IST calendar day at its "HH:mm" time, midnight when there is none. */
function startsAt(e: PlannerEvent): number | null {
  if (!e.date) return null;
  const date = new Date(e.date).toLocaleDateString("en-CA", { timeZone: IST });
  const time = /^\d{1,2}:\d{2}$/.test(e.time ?? "") ? e.time!.padStart(5, "0") : "00:00";
  return new Date(`${date}T${time}:00+05:30`).getTime();
}

function Countdown({ name, event }: { name: string; event: PlannerEvent }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const at = startsAt(event);
  if (at === null) return <Card title={name}><p className="text-muted">No date set yet.</p></Card>;
  const left = Math.abs(at - now), days = Math.floor(left / 864e5);
  const clock = `${Math.floor(left / 36e5) % 24}h ${Math.floor(left / 6e4) % 60}m ${Math.floor(left / 1e3) % 60}s`;
  return (
    <Card title={name}>
      <div className="num text-[26px] font-semibold leading-tight">
        {at > now ? `${days}d ${clock}` : days === 0 ? "Today" : `${days} day${days === 1 ? "" : "s"} ago`}
      </div>
      <p className="mt-2 text-xs text-muted">{[day(event.date!), event.venue].filter(Boolean).join(" · ")}</p>
    </Card>
  );
}

const Figures = ({ items }: { items: [string, string | number][] }) => (
  <dl className="grid grid-cols-3 gap-3">
    {items.map(([label, value]) => (
      <div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="num mt-1 text-lg font-semibold">{value}</dd></div>
    ))}
  </dl>
);

function Body({ d }: { d: PlannerDashboard }) {
  const { budget, checklist, guests, upcomingPayments: due, hotels, shopping, gifts, eventSpend } = d;
  const done = checklist.total ? checklist.done / checklist.total : 0;
  const spend = d.categories.filter((c) => c.budgetPaise > 0 || c.actualPaise > 0);
  const biggest = Math.max(...spend.map((c) => Math.max(c.budgetPaise, c.actualPaise)), 1);
  const topPayer = Math.max(...d.whoPaid.map((p) => p.paidPaise), 1);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        {EVENTS.map((e) => <Countdown key={e} name={e === "wedding" ? "Wedding" : "Reception"} event={d.couple[e]} />)}
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
        <StatCard label={budget.remainingPaise < 0 ? "Over budget" : "Budget remaining"} value={inr(Math.abs(budget.remainingPaise))}
          tone={budget.remainingPaise < 0 ? "bad" : "neutral"} sub={budget.totalPaise ? `of ${inr(budget.totalPaise)}` : "No budget set"} />
        <StatCard label="Paid" value={inr(budget.spentPaise)} sub={`${inr(budget.committedPaise)} committed`} />
        <StatCard label="Due in 7 days" value={inr(due.dueWeekPaise)} tone={due.overdueCount ? "bad" : "neutral"}
          sub={due.overdueCount ? `${due.overdueCount} overdue` : "None overdue"} />
        <StatCard label="Checklist" value={`${Math.round(done * 100)}%`} sub={`${checklist.total - checklist.done} left`}><Meter ratio={done} tone="neutral" /></StatCard>
        <StatCard label="RSVPs" value={String(guests.wedding.yes)} sub={`${guests.wedding.pending + guests.wedding.maybe} pending`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Upcoming payments">
          {due.items.length === 0 ? <p className="text-muted">Nothing due.</p> : (
            <RowList>{due.items.map((p) => (
              <ListRow key={p.id} title={p.title} subtitle={[p.vendorName, day(p.dueDate)].filter(Boolean).join(" · ")} trailing={inr(p.amountPaise)}
                leading={p.overdue ? <Badge variant="bad">Overdue</Badge> : undefined} />
            ))}</RowList>
          )}
        </Card>
        <Card title="Next tasks">
          {checklist.next.length === 0 ? <p className="text-muted">{checklist.total ? "All caught up." : "No tasks yet."}</p> : (
            <RowList>{checklist.next.map((t) => <ListRow key={t.id} title={t.title} subtitle={t.dueDate ? day(t.dueDate) : t.timeframe} />)}</RowList>
          )}
        </Card>
      </div>

      <Card title="Spend by category">
        {spend.length === 0 ? <p className="text-muted">No expenses or category budgets yet.</p> : (
          <div className="space-y-3">{spend.map((c) => (
            <BarRow key={c.categoryId} label={c.name} ratio={c.actualPaise / biggest}
              value={`${inr(c.actualPaise)}${c.budgetPaise ? ` of ${inr(c.budgetPaise)}${c.actualPaise > c.budgetPaise ? " · over" : ""}` : ""}`} />
          ))}</div>
        )}
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card title="Guests">
          <table className="w-full text-[13px]">
            <thead><tr className="text-xs text-muted">{["Event", "Invited", "Confirmed", "Headcount"].map((h, i) => <th key={h} scope="col" className={i ? "text-right font-normal" : "text-left font-normal"}>{h}</th>)}</tr></thead>
            <tbody>{EVENTS.map((e) => (
              <tr key={e} className="border-t border-line-soft">
                <th scope="row" className="py-1.5 text-left font-medium capitalize">{e}</th>
                <td className="num text-right">{guests[e].invited}</td>
                <td className="num text-right">{guests[e].yes}</td>
                <td className="num text-right">{guests[e].headcountConfirmed}/{guests[e].headcountInvited}</td>
              </tr>
            ))}</tbody>
          </table>
        </Card>
        <Card title="Hotels"><Figures items={[["Rooms", hotels.roomsBooked], ["Assigned", hotels.guestsAssigned], ["Unassigned", hotels.unassignedGuests]]} /></Card>
        <Card title="Shopping"><Figures items={[["Bought", shopping.bought], ["Left", shopping.remaining], ["Est. cost", inr(shopping.remainingEstimatedPaise)]]} /></Card>
        <Card title="Gifts"><Figures items={[["Cash", inr(gifts.cashTotalPaise)], ["Gifts", gifts.count]]} /></Card>
        <Card title="Who paid what">
          {d.whoPaid.length === 0 ? <p className="text-muted">No expense says who paid it yet.</p> : (
            <div className="space-y-3">{d.whoPaid.map((p) => <BarRow key={p.userId} label={p.name} value={inr(p.paidPaise)} ratio={p.paidPaise / topPayer} />)}</div>
          )}
        </Card>
        <Card title="Event split">
          <RowList>
            <ListRow title="Wedding" trailing={inr(eventSpend.wedding.actualPaise)} />
            <ListRow title="Reception" trailing={inr(eventSpend.reception.actualPaise)} />
            <ListRow title="Shared" trailing={inr(eventSpend.both.actualPaise)} />
          </RowList>
        </Card>
      </div>
    </div>
  );
}

export default function Wedding() {
  const q = usePlannerDashboard();
  return (
    <PageLayout title={q.data?.couple.names || "Wedding"} icon={Heart} error={q.error} description="Budget, payments, checklist and guests for the wedding and reception">
      {q.isLoading ? <div className="space-y-4"><div className="grid grid-cols-2 gap-4"><StatSkeleton /><StatSkeleton /></div><PanelSkeleton /></div>
        : q.data ? <Body d={q.data} /> : <EmptyState icon={Heart}>The planner could not be loaded.</EmptyState>}
    </PageLayout>
  );
}
