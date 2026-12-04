"use client";

import { Heart } from "@phosphor-icons/react";
import { Badge } from "@/components/atoms";
import { BarRow, Card, ListRow, Meter, PanelSkeleton, RowList, StatCard } from "@/components/molecules";
import { CashForecast, WeddingHeadlines } from "@/components/organisms";
import { PageLayout } from "@/components/templates";
import { cn } from "@/lib/cn";
import { inr } from "@/lib/money";
import { shortDate, useWeddingFinance, type WeddingReport } from "@/lib/wedding-finance";

const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-[13px] text-muted">{children}</p>;

function Budget({ r }: { r: WeddingReport }) {
  const w = r.wedding;
  const parts = [{ name: "Paid", paise: Math.max(w.paidPaise, 0), color: "bg-ink" }, { name: "Booked, unpaid", paise: w.bookedUnpaidPaise, color: "bg-warn" }, { name: "Only planned", paise: w.plannedUnpaidPaise, color: "bg-faint" }];
  const scale = Math.max(w.budgetPaise, w.forecastPaise, 1), over = w.budgetPaise > 0 ? w.forecastPaise - w.budgetPaise : 0;
  return (
    <Card title="Budget burn">
      <div className="flex h-3 w-full bg-tint" role="img" aria-label={parts.map((p) => `${p.name} ${inr(p.paise)}`).join(", ")}>
        {parts.map((p) => <span key={p.name} className={p.color} style={{ width: `${(p.paise / scale) * 100}%` }} />)}
      </div>
      <ul className="mt-3 space-y-1 text-[13px]">
        {parts.map((p) => <li key={p.name} className="flex items-center gap-2"><span className={cn("size-2.5", p.color)} /><span className="flex-1">{p.name}</span><span className="num">{inr(p.paise)}</span></li>)}
      </ul>
      <p className="num mt-3 border-t border-line pt-3 text-[13px]">
        Forecast {inr(w.forecastPaise)}{w.budgetPaise > 0 ? <> of {inr(w.budgetPaise)} · <strong className={over > 0 ? "text-loss" : "text-gain"}>{inr(Math.abs(over))} {over > 0 ? "over" : "under"}</strong></> : " · no total budget set"}
      </p>
      {w.shoppingPaise > 0 && <p className="mt-1 text-xs text-muted">Plus {inr(w.shoppingPaise)} on the shopping list that isn&apos;t an expense yet, and not counted above.</p>}
    </Card>
  );
}

function Overruns({ r }: { r: WeddingReport }) {
  return (
    <Card title="Categories over budget">
      {r.wedding.overruns.length === 0 ? <Empty>No category is forecast over its budget.</Empty> : (
        <div className="space-y-3">
          {r.wedding.overruns.map((o) => (
            <div key={o.name}>
              <div className="mb-1.5 flex justify-between gap-3 text-[13px]"><span>{o.name}</span><span className="num text-loss">+{inr(o.forecastPaise - o.budgetPaise)}</span></div>
              <Meter ratio={o.budgetPaise / o.forecastPaise} tone="bad" />
              <p className="num mt-1 text-xs text-muted">{inr(o.forecastPaise)} against {inr(o.budgetPaise)}</p>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function Calendar({ r }: { r: WeddingReport }) {
  return (
    <Card title="Payment calendar · overdue and next 90 days">
      {r.calendar.length === 0 ? <Empty>Nothing dated is due.</Empty> : (
        <div className="max-h-96 overflow-y-auto">
          <RowList>
            {r.calendar.map((c, i) => <ListRow key={i} title={c.title} subtitle={<>{shortDate(c.date)}{c.kind === "wedding" && " · wedding"}</>} trailing={<span className="flex items-center gap-2">{c.overdue && <Badge variant="warn">Overdue</Badge>}{inr(c.paise)}</span>} />)}
          </RowList>
        </div>
      )}
      {r.wedding.undatedCount > 0 && <p className="mt-3 text-xs text-warn">{r.wedding.undatedCount} wedding due{r.wedding.undatedCount === 1 ? "" : "s"} ({inr(r.wedding.undatedPaise)}) have no date and aren&apos;t listed.</p>}
    </Card>
  );
}

function Sources({ r }: { r: WeddingReport }) {
  const w = r.wedding, top = Math.max(...w.paidBy.map((p) => p.paise), 1), total = w.paidBy.reduce((n, p) => n + p.paise, 0);
  return (
    <Card title="Where the money comes from">
      {w.paidBy.length === 0 ? <Empty>No payments recorded yet.</Empty> : (
        <div className="space-y-3 text-[13px]">{w.paidBy.map((p) => <BarRow key={p.name} label={p.name} value={`${inr(p.paise)} · ${Math.round((p.paise / total) * 100)}%`} ratio={p.paise / top} />)}</div>
      )}
      <ul className="mt-4 border-t border-line pt-2">
        <ListRow title="Split paybacks still owed to you" trailing={inr(w.splitOwedPaise)} />
        <ListRow title="Cash gifts received" trailing={inr(w.cashGiftsPaise)} />
        <ListRow title="Still expected from family" subtitle="Set in wedding settings" trailing={inr(w.familyPaise)} />
      </ul>
    </Card>
  );
}

function Ladder({ r }: { r: WeddingReport }) {
  const need = r.toPayPaise + r.billsPaise, have = r.ladder[r.ladder.length - 1]?.cumulativePaise ?? 0;
  return (
    <Card title="If cash falls short · what comes next">
      <p className="num mb-2 text-[13px] text-muted">Wedding and 90 days of bills need {inr(need)}.</p>
      {r.ladder.length === 0 ? <Empty>No cash or investments recorded.</Empty> : (
        <RowList>
          {r.ladder.map((l) => <ListRow key={l.name} title={l.name} subtitle={`Running total ${inr(l.cumulativePaise)}`} trailing={<span className="flex items-center gap-2">{l.needed && <Badge variant="solid">Needed</Badge>}{inr(l.paise)}</span>} />)}
        </RowList>
      )}
      {have < need && <p role="alert" className="mt-3 text-[13px] text-loss">Even all of it falls {inr(need - have)} short.</p>}
      <p className="mt-3 text-xs text-muted">Investments are at current value, before tax, exit loads or market falls.</p>
    </Card>
  );
}

export default function WeddingMoney() {
  const q = useWeddingFinance(), r = q.data;
  return (
    <PageLayout title="Wedding Money" icon={Heart} error={q.error} description="Whether both of your finances cover what the wedding still needs">
      {!r ? !q.error && <PanelSkeleton /> : (
        <div className="space-y-4">
          <WeddingHeadlines r={r} />
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard label="Runway after the wedding" value={`${r.runwayAfterDays} days`} sub="Cash left after paying, at your usual burn with no salary" />
            <StatCard label="Net worth after commitments" tone={r.netWorthAfterPaise < 0 ? "bad" : "neutral"} value={inr(r.netWorthAfterPaise)} sub={`${inr(r.netWorthPaise)} today, less what is still to pay`} />
            <StatCard label="Wedding spend this month" value={inr(r.weddingThisMonthPaise)} sub="From linked bank payments; left out of your usual daily spend" />
          </div>
          <CashForecast r={r} />
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Calendar r={r} />
            <div className="space-y-4"><Budget r={r} /><Overruns r={r} /></div>
            <Sources r={r} />
            <Ladder r={r} />
          </div>
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
            <StatCard label="Cost per confirmed guest" value={r.costPerGuestPaise ? inr(r.costPerGuestPaise) : "–"} sub={`${r.wedding.confirmedHeads} people have said yes`} />
            <StatCard label="Actual vs estimate" value={r.estimateAccuracyPct ? `${r.estimateAccuracyPct}%` : "–"} sub="Over 100% means costs run above estimates" />
            <StatCard label="Dues with no date" tone={r.wedding.undatedCount ? "warn" : "neutral"} value={String(r.wedding.undatedCount)} href="/wedding/expenses" sub={`${inr(r.wedding.undatedPaise)} the calendar can't place`} />
            <StatCard label="Rooms" tone={r.wedding.guestsUnassigned ? "warn" : "neutral"} value={`${r.wedding.rooms} booked`} href="/wedding/hotels" sub={`${r.wedding.guestsNeedingRoom} guests need a stay · ${r.wedding.guestsUnassigned} unassigned`} />
            <StatCard label="Gift recovery" value={`${r.giftRecoveryPct}%`} sub="Cash gifts ÷ forecast total spend" />
          </div>
        </div>
      )}
    </PageLayout>
  );
}
