"use client";

import { useState } from "react";
import Link from "next/link";
import { type CopilotOverview, type Dashboard, type Flow, type PeriodKey } from "@/lib/api";
import { cn } from "@/lib/cn";
import { addDays, addMonths, isoDay, parseDay, shortDate } from "@/lib/dates";
import { inr } from "@/lib/money";
import { Card } from "../molecules/card";
import { EmptyState } from "../molecules/empty-state";
import { Skeleton } from "../molecules/skeleton";
import { Sankey } from "./sankey";

const whole = (paise: number) => inr(Math.round(paise / 100) * 100);
const link = "underline-offset-4 hover:underline";

/** The signature card: what you are worth, and how much of it you can use. Point-in-time, so the period never changes it. */
export function PositionHero({ position: p, copilot, copilotFailed, className }: { position: Dashboard["position"]; copilot?: CopilotOverview; copilotFailed?: boolean; className?: string }) {
  const change = p.netWorthChangePaise, since = p.netWorthChangeSince, safe = copilot?.safe;
  return (
    <section aria-label="Your financial position" className={cn("brand-gradient flex min-h-[300px] min-w-0 flex-col justify-between gap-8 rounded-lg p-6 text-white [text-shadow:0_1px_3px_rgba(1,14,52,.85)] sm:p-8", className)}>
      <div>
        <h2 className="text-[13px] text-white/80"><Link href="/reports?tab=worth" className={link}>Net worth</Link></h2>
        <div className="num mt-1 break-words text-[40px] font-semibold leading-[1.1] tracking-tight sm:text-[56px]">{inr(p.netWorthPaise)}</div>
        {change !== undefined && (
          <p className="num mt-2 text-[14px] text-white/80">
            <span className={cn("font-semibold", change > 0 ? "text-[#93e4bb]" : change < 0 ? "text-[#ffb4a8]" : "text-white")}>
              {change > 0 ? "▲ " : change < 0 ? "▼ " : ""}{inr(Math.abs(change))}
            </span>{" "}
            {change === 0 ? "change " : change > 0 ? "up " : "down "}since {since ? shortDate(since) : "last month"}
          </p>
        )}
        <p className="num mt-1 text-[12px] text-white/70">
          Cash and investments{p.liabilitiesPaise > 0 && <>, before <Link href="/emis" className="underline underline-offset-2">{inr(p.liabilitiesPaise)} owed on loans</Link></>}
        </p>
      </div>

      <dl className="grid grid-cols-1 gap-x-10 gap-y-4 border-t border-white/25 pt-5 min-[420px]:grid-cols-2 sm:max-w-[26rem]">
        <div className="min-w-0">
          <dt className="text-[13px] text-white/80">Available cash</dt>
          <dd className="num mt-0.5 break-words text-[24px] font-semibold leading-tight">{inr(p.cashPaise)}</dd>
          <dd className="mt-0.5 text-[12px] text-white/90"><Link href="/accounts" className={link}>In {p.accounts} account{p.accounts === 1 ? "" : "s"}</Link></dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[13px] text-white/80">Safe to spend today</dt>
          <dd className="num mt-0.5 break-words text-[24px] font-semibold leading-tight">
            {safe ? whole(safe.todayPaise) : copilotFailed ? "–" : <span className="my-1 block h-6 w-24 animate-pulse bg-white/20" role="status" aria-label="Loading" />}
          </dd>
          {safe && (
            <dd className="num mt-0.5 text-[12px] text-white/90">
              <Link href="/copilot" className={link} title={`${safe.mode.label} mode. See the maths or change it on Copilot.`}>
                {safe.spentPaise === 0 ? `${safe.mode.label} mode` : safe.leftPaise >= 0 ? `${whole(safe.leftPaise)} left after today's spending` : `${whole(-safe.leftPaise)} over today`}
              </Link>
            </dd>
          )}
        </div>
      </dl>
    </section>
  );
}

/** The stretch a period is compared with: the same number of days, one period earlier. Undefined while a custom period is incomplete. */
export function previousRange(period: PeriodKey, custom: { from: string; to: string }) {
  const today = isoDay(new Date()), start = `${today.slice(0, 7)}-01`;
  switch (period) {
    case "month": return { from: addMonths(start, -1), to: addMonths(today, -1) };
    case "last": return { from: addMonths(start, -2), to: addDays(addMonths(start, -1), -1) };
    case "3m": return { from: addMonths(start, -5), to: addMonths(today, -3) };
    default: {
      if (!custom.from || !custom.to) return undefined;
      const days = Math.round((parseDay(custom.to)!.getTime() - parseDay(custom.from)!.getTime()) / 86_400_000);
      const to = addDays(custom.from, -1);
      return { from: addDays(to, -days), to };
    }
  }
}

const rangeLabel = ({ from, to }: { from: string; to: string }) =>
  from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8))}–${shortDate(`${to}T00:00:00`)}` : `${shortDate(`${from}T00:00:00`)} – ${shortDate(`${to}T00:00:00`)}`;

const signed = (paise: number) => `${paise > 0 ? "+" : paise < 0 ? "−" : ""}${inr(Math.abs(paise))}`;

/** "₹3,200 more" than before. Coloured only where more or less is plainly better or worse. */
function Delta({ now, then, better }: { now: number; then?: number; better?: "more" | "less" }) {
  if (then === undefined) return null;
  const d = now - then;
  if (d === 0) return <span className="block text-[12px] text-muted">No change</span>;
  const tone = !better ? "text-muted" : (d > 0) === (better === "more") ? "text-gain" : "text-loss";
  return <span className={cn("num block text-[12px]", tone)}>{inr(Math.abs(d))} {d > 0 ? "more" : "less"}</span>;
}

function Line({ label, value, note, href, children }: { label: string; value: string; note?: string; href?: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line py-2.5">
      <dt className="min-w-0 text-[14px] text-sub">
        {href ? <Link href={href} className={link}>{label}</Link> : label}
        {note && <span className="block text-[12px] text-muted">{note}</span>}
      </dt>
      <dd className="shrink-0 text-right"><span className="num block text-[18px] font-medium leading-snug text-ink">{value}</span>{children}</dd>
    </div>
  );
}

/** The period as a statement: what came in, where it went and what cash was left. The lines add up to the last one. */
export function PeriodStatement({ cashflow: c, previous, range, copilot }: { cashflow?: Dashboard["cashflow"]; previous?: Dashboard["cashflow"]; range?: { from: string; to: string }; copilot?: CopilotOverview }) {
  // A first month carrying spending from before Catalyst cannot be compared like for like, nor can an empty stretch.
  const before = c && previous && c.earlierSpentPaise === 0 && previous.sources.length + previous.dests.length > 0 ? previous : undefined;
  const charged = c?.sources.find((f) => f.id === "card-charged")?.paise ?? 0;
  const bills = c?.dests.find((f) => f.id === "out-card-bills")?.paise ?? 0;
  const r = copilot?.runway;
  const days = r && Math.round(r.days), goal = r && Math.round(r.goalDays);
  return (
    <>
      {!c ? <div className="space-y-3 py-3" role="status" aria-label="Loading">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full" />)}</div> : (
        <>
          <dl className="border-t border-ink">
            <Line label="Income" value={inr(c.incomePaise)} href="/transactions"><Delta now={c.incomePaise} then={before?.incomePaise} better="more" /></Line>
            <Line label="Spent" value={inr(c.spentPaise)} href="/reports?tab=spending"
              note={c.weddingPaise > 0 ? `${inr(c.weddingPaise)} of it for the wedding` : c.earlierSpentPaise > 0 ? `${inr(c.earlierSpentPaise)} of it before Catalyst` : undefined}>
              <Delta now={c.spentPaise} then={before?.spentPaise} better="less" />
            </Line>
            <Line label="Invested" value={inr(c.investedPaise)} href="/portfolio"><Delta now={c.investedPaise} then={before?.investedPaise} /></Line>
            {charged > 0 && <Line label="Bought on card, paid later" value={`+${inr(charged)}`} href="/cards" />}
            {bills > 0 && <Line label="Card bills paid" value={`−${inr(bills)}`} href="/cards" />}
          </dl>
          <div className="flex items-start justify-between gap-4 pt-3">
            <div className="min-w-0">
              <div className="text-[15px] font-semibold">Net cash flow</div>
              {before && range && <div className="text-[12px] text-muted">Changes are against {rangeLabel(range)}</div>}
            </div>
            <div className="shrink-0 text-right">
              <div className={cn("num text-[30px] font-semibold leading-tight tracking-tight", c.netPaise < 0 && "text-loss")}>{signed(c.netPaise)}</div>
              <Delta now={c.netPaise} then={before?.netPaise} better="more" />
            </div>
          </div>
        </>
      )}
      {r && days !== undefined && r.burnDailyPaise > 0 && (
        <p className="mt-4 text-[13px] text-sub">
          <Link href="/copilot" className={link}>Runway today: <b className="num font-semibold text-ink">{days} days</b></Link> without a salary
          {goal! > 0 && (days >= goal! ? <span className="text-gain">, past your {goal}-day buffer.</span> : <span className="text-warn">, {goal! - days} short of your {goal}-day buffer.</span>)}
        </p>
      )}
    </>
  );
}

/** The period's money flow, full width. Every node is drawn, so both sides add up to the statement above. */
export function MoneyFlow({ cashflow: c, label }: { cashflow?: Dashboard["cashflow"]; label: string }) {
  const [sel, setSel] = useState<string>();
  const picked: Flow | undefined = c && [...c.sources, ...c.dests].find((f) => f.id === sel);
  return (
    <Card title="Where your money went" action={<Link href="/reports" className="text-[12px] font-medium text-primary underline-offset-2 hover:underline">Break it down in Reports</Link>}>
      {!c ? <Skeleton className="h-80 w-full" /> : c.sources.length === 0 ? <EmptyState>No money came in or went out in this period.</EmptyState> : (
        <>
          <p className="num -mt-2 mb-4 text-[13px] text-muted" aria-live="polite">
            {picked
              ? <><b className="font-semibold text-ink">{picked.name}</b> · {inr(picked.paise)}{c.incomePaise > 0 && ` · ${Math.round((picked.paise / c.incomePaise) * 100)}% of income`}{picked.count > 0 && ` · ${picked.count} transaction${picked.count === 1 ? "" : "s"}`}</>
              : `${label}. Select a flow for its share.`}
          </p>
          <Sankey fit sources={c.sources} dests={c.dests} income={c.incomePaise} selected={picked?.id} onSelect={(f) => setSel(f.id === sel ? undefined : f.id)} />
        </>
      )}
    </Card>
  );
}
