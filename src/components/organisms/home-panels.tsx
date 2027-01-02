"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, CalendarDots, PaperPlaneRight, PiggyBank, Plus, Timer, type Icon } from "@phosphor-icons/react";
import { type CopilotOverview, type Dashboard, type Flow, useAccounts, useCards, useCategories, useMonthly, useTransactions, useVendors } from "@/lib/api";
import { cn } from "@/lib/cn";
import { shortDate } from "@/lib/dates";
import { useFindings } from "@/lib/findings";
import { inr } from "@/lib/money";
import { isDebit, sourceLabel, vendorLabel } from "@/lib/txn";
import type { WeddingReport } from "@/lib/wedding-finance";
import { Card } from "../molecules/card";
import { EmptyState } from "../molecules/empty-state";
import { Skeleton } from "../molecules/skeleton";
import { Tabs } from "../molecules/tabs";
import { NudgeRow } from "./copilot-panels";
import { FindingRow } from "./findings-panel";
import { ImportStatementButton } from "./import-statement";
import { Sankey } from "./sankey";
import { TransactionDialog } from "./transaction-dialog";

const whole = (paise: number) => inr(Math.round(paise / 100) * 100);
const more = "text-[12px] font-medium text-primary hover:underline underline-offset-2";

/** The one headline card: cash in hand and what is safe to spend today. */
export function BalanceHero({ position: p, copilot, className }: { position: Dashboard["position"]; copilot?: CopilotOverview; className?: string }) {
  const [adding, setAdding] = useState(false);
  const accounts = useAccounts().data ?? [];
  return (
    <section className={cn("brand-gradient flex min-w-0 flex-col justify-between gap-5 rounded-lg p-5 text-white", className)}>
      <div>
        <div className="flex items-baseline justify-between gap-3 text-[13px] text-white/85">
          <span>Cash in accounts</span>
          <Link href="/accounts" className="underline-offset-2 hover:underline">{p.accounts} account{p.accounts === 1 ? "" : "s"}</Link>
        </div>
        <div className="num mt-1 break-words text-[34px] font-semibold leading-tight tracking-tight">{inr(p.cashPaise)}</div>
        <Link href="/reports?tab=worth" className="num text-[12px] text-white/85 underline-offset-2 hover:underline">Net worth {inr(p.netWorthPaise)}</Link>
        {copilot && (
          <div className="mt-4 border-t border-white/25 pt-3">
            <div className="text-[13px] text-white/85">Safe to spend today · {copilot.safe.mode.label}</div>
            <div className="num text-[22px] font-semibold leading-snug">{whole(copilot.safe.todayPaise)}</div>
            <Link href="/copilot" className="text-[12px] text-white/85 underline underline-offset-2">Change mode or see the maths</Link>
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setAdding(true)} className="inline-flex h-10 items-center gap-1.5 rounded-md bg-white px-4 text-[13px] font-medium text-[#0f1b33] transition-transform active:scale-[0.985]"><Plus size={14} weight="bold" />Add transaction</button>
        <span className="[&_button]:h-10 [&_button]:bg-[#01103a] [&_button]:px-4"><ImportStatementButton accounts={accounts} /></span>
      </div>
      {adding && <TransactionDialog onClose={() => setAdding(false)} />}
    </section>
  );
}

function Tile({ label, value, sub, icon: Icon, chip, href, children }: { label: string; value: string; sub: string; icon: Icon; chip: string; href: string; children?: React.ReactNode }) {
  return (
    <Link href={href} className="flex min-w-0 flex-col rounded-lg border border-line bg-surface p-4 transition-colors hover:border-strong">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-sub">{label}</span>
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-md", chip)}><Icon size={16} weight="bold" /></span>
      </div>
      <div className="num mt-3 break-words text-[22px] font-semibold leading-tight">{value}</div>
      <div className="mt-1.5 text-[12px] leading-snug text-muted">{sub}</div>
      {children}
    </Link>
  );
}

/** Income, spending, investing and how long cash would last. */
export function StatTiles({ d, copilot }: { d: Dashboard; copilot?: CopilotOverview }) {
  const c = d.cashflow, r = copilot?.runway;
  const spentNote = c.weddingPaise > 0 ? `Includes ${inr(c.weddingPaise)} for the wedding` : c.earlierSpentPaise > 0 ? `Includes ${inr(c.earlierSpentPaise)} before Catalyst` : "Without transfers and investments";
  const days = r ? Math.round(r.days) : d.upcoming.runwayCashDays;
  const goal = r && r.goalDays > 0 ? Math.round(r.goalDays) : 0;
  return (
    <>
      <Tile label="Income" value={inr(c.incomePaise)} href="/transactions" icon={ArrowDownLeft} chip="bg-primary text-white"
        sub={c.savingsRate === undefined ? "No income in this period" : `You kept ${Math.round(c.savingsRate * 100)}% of it`} />
      <Tile label="Spent" value={inr(c.spentPaise)} href="/reports?tab=spending" icon={ArrowUpRight} chip="bg-accent text-white" sub={spentNote} />
      <Tile label="Invested" value={inr(c.investedPaise)} href="/portfolio" icon={PiggyBank} chip="bg-primary text-white"
        sub={`Net cash ${c.netPaise > 0 ? "+" : ""}${inr(c.netPaise)}`} />
      <Tile label="Runway" value={days === undefined ? "–" : `${days} days`} href="/copilot" icon={Timer} chip="bg-accent text-white"
        sub={days === undefined ? "Nothing spent yet to measure" : goal ? `Emergency fund goal is ${goal} days` : "How long cash lasts with no salary"}>
        {goal > 0 && days !== undefined && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-tint" role="progressbar" aria-label="Emergency fund" aria-valuenow={Math.min(days, goal)} aria-valuemin={0} aria-valuemax={goal}>
            <div className="h-full bg-primary" style={{ width: `${Math.min(days / goal, 1) * 100}%` }} />
          </div>
        )}
      </Tile>
    </>
  );
}

const monthName = (m: string, year = false) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", ...(year && { year: "numeric" }), timeZone: "UTC" });

const LEGEND = (
  <span className="flex items-center gap-4 text-[12px] text-muted">
    <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-primary" />Income</span>
    <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-accent" />Spent</span>
  </span>
);

const DESTS = 6;

/** The period's money flow, kept short: the largest destinations and the rest as one. */
function FlowView({ cashflow: c }: { cashflow: Dashboard["cashflow"] }) {
  const [sel, setSel] = useState<Flow>();
  const sorted = [...c.dests].sort((a, b) => b.paise - a.paise);
  const rest = sorted.slice(DESTS);
  const dests: Flow[] = rest.length < 2 ? sorted : [...sorted.slice(0, DESTS), { id: "rest", name: "Everything else", tone: "discretionary", paise: rest.reduce((t, f) => t + f.paise, 0), count: rest.reduce((t, f) => t + f.count, 0), txns: [] }];
  if (c.sources.length === 0) return <EmptyState>No money came in or went out in this period.</EmptyState>;
  return (
    <>
      <p className="num mb-3 text-[13px] text-sub" aria-live="polite">
        {sel ? <><b className="font-semibold text-ink">{sel.name}</b> · {inr(sel.paise)}{c.incomePaise > 0 && ` · ${Math.round((sel.paise / c.incomePaise) * 100)}% of income`}</> : "Select a flow to see its share."}
      </p>
      <Sankey compact sources={c.sources} dests={dests} income={c.incomePaise} selected={sel?.id} onSelect={(f) => setSel(f.id === sel?.id ? undefined : f)} />
    </>
  );
}

type FlowTab = "monthly" | "flow";

/** Income against spending, month by month. Given the period's cash flow, a second tab shows where that money went. */
export function MonthlyChart({ flow, className }: { flow?: Dashboard["cashflow"]; className?: string }) {
  const [tab, setTab] = useState<FlowTab>("monthly");
  const q = useMonthly();
  const [at, setAt] = useState<number>();
  const all = q.data ?? [];
  // Months before the first record are left off, but never fewer than six are drawn.
  const first = all.findIndex((m) => m.incomePaise || m.spentPaise);
  const months = all.slice(Math.max(Math.min(first < 0 ? all.length : first, all.length - 6), 0));
  const max = Math.max(...months.flatMap((m) => [m.incomePaise, m.spentPaise]), 1);
  const shown = months[at ?? months.length - 1];
  return (
    <Card title="Cash flow" className={cn("flex flex-col", className)} action={flow
      ? <Tabs<FlowTab> value={tab} onChange={setTab} items={[{ value: "monthly", label: "Monthly" }, { value: "flow", label: "Money flow" }]} />
      : LEGEND}>
      {flow && tab === "flow" ? <FlowView cashflow={flow} />
        : q.error ? <p role="alert" className="text-[13px] text-muted">Monthly figures could not be loaded: {q.error.message}</p>
        : !q.data ? <Skeleton className="h-56 w-full" />
        : first < 0 ? <EmptyState>No income or spending recorded in the last 12 months.</EmptyState> : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="num text-[13px] text-sub" aria-live="polite">
              <b className="font-semibold text-ink">{monthName(shown.month, true)}</b> · Income {inr(shown.incomePaise)} · Spent {inr(shown.spentPaise)}
            </p>
              {flow && LEGEND}
            </div>
            <div className="mt-4 flex h-52 items-stretch gap-1 sm:gap-2" onPointerLeave={() => setAt(undefined)}>
              {months.map((m, i) => (
                <button key={m.month} type="button" onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onClick={() => setAt(i)}
                  aria-label={`${monthName(m.month, true)}: income ${inr(m.incomePaise)}, spent ${inr(m.spentPaise)}`}
                  className={cn("flex min-w-0 flex-1 flex-col items-center gap-2 rounded-md pt-1 transition-colors", i === at && "bg-hover")}>
                  <span className="flex w-full flex-1 items-end justify-center gap-0.5">
                    <span className="w-2/5 max-w-4 rounded-t-[4px] bg-primary" style={{ height: `${(m.incomePaise / max) * 100}%` }} />
                    <span className="w-2/5 max-w-4 rounded-t-[4px] bg-accent" style={{ height: `${(m.spentPaise / max) * 100}%` }} />
                  </span>
                  <span className="text-[11px] text-muted">{monthName(m.month)}</span>
                </button>
              ))}
            </div>
          </>
        )}
    </Card>
  );
}

const SHOWN = 3;

/** Everything that wants an answer, most pressing first, three at a time. The rest is on Copilot and its own pages. */
export function NeedsYou({ d, copilot, overBudget, wedding, className }: { d: Dashboard; copilot?: CopilotOverview; overBudget: number; wedding?: WeddingReport; className?: string }) {
  const findings = useFindings().data?.items ?? [];
  const alert = (key: string, href: string, text: string) => (
    <Link key={key} href={href} className="flex items-center justify-between gap-3 rounded-md bg-warn-bg px-4 py-3 text-[13px] text-warn">
      <span>{text}</span><ArrowRight size={14} className="shrink-0" />
    </Link>
  );
  const items = [
    overBudget > 0 && alert("budgets", "/budgets", `${overBudget} budget${overBudget === 1 ? " is" : "s are"} at 80% or more this month`),
    wedding && wedding.gapPaise < 0 && alert("wedding", "/wedding-money", `Wedding funding is short by ${inr(-wedding.gapPaise)}`),
    d.needsProfile && alert("profile", "/profile", "Add your salary and investments to unlock runway and daily budget"),
    copilot?.top && <NudgeRow key="nudge" n={copilot.top} compact />,
    ...findings.map((f) => <FindingRow key={f.id} f={f} path="/personal-finance" />),
  ].filter(Boolean);
  const left = items.length - SHOWN;
  return (
    <Card title="Needs you" className={className} action={<Link href="/copilot" className={more}>{left > 0 ? `${left} more` : "Open Copilot"}</Link>}>
      {items.length === 0 ? <p className="text-[13px] text-muted">Nothing needs you right now.</p> : <div className="space-y-2">{items.slice(0, SHOWN)}</div>}
    </Card>
  );
}

const PROMPTS = ["How am I doing this month?", "Where can I cut spending?", "Forecast my balance"];

/** A way into the AI chat from the dashboard. */
export function AskCard({ className }: { className?: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const ask = (text: string) => router.push(`/ai?q=${encodeURIComponent(text)}`);
  return (
    <Card className={className}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="flex shrink-0 items-center gap-3">
          <span className="brand-orb size-10 shrink-0 rounded-full" aria-hidden />
          <h2 className="text-[15px] font-semibold">Ask Catalyst AI</h2>
        </div>
        <form className="flex min-w-0 flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) ask(q.trim()); }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Your question" placeholder="Ask anything" className="h-10 min-w-0 flex-1 rounded-md border border-line bg-surface px-3 text-[13px] outline-none focus:border-primary" />
          <button type="submit" aria-label="Send" disabled={!q.trim()} className="grid size-10 shrink-0 place-items-center rounded-md bg-primary text-white disabled:opacity-50"><PaperPlaneRight size={16} weight="fill" /></button>
        </form>
        <div className="flex flex-wrap gap-1.5">
          {PROMPTS.map((p) => <button key={p} type="button" onClick={() => ask(p)} className="rounded-md border border-line px-2.5 py-1.5 text-[12px] text-sub hover:border-primary hover:text-primary">{p}</button>)}
        </div>
      </div>
    </Card>
  );
}

/** The last few transactions, whatever day they fell on. */
export function LatestTransactions({ className }: { className?: string }) {
  const q = useTransactions({}, 6);
  const accounts = useAccounts().data ?? [], cards = useCards().data ?? [], cats = useCategories().data ?? [], vendors = useVendors().data ?? [];
  return (
    <Card title="Recent transactions" className={className} action={<Link href="/transactions" className={more}>View all</Link>}>
      {q.error ? <p role="alert" className="text-[13px] text-muted">{q.error.message}</p> : !q.data ? <Skeleton className="h-56 w-full" /> : q.data.length === 0 ? <EmptyState>No transactions yet</EmptyState> : (
        <ul className="-my-2 divide-y divide-line-soft">
          {q.data.map((t) => {
            const debit = isDebit(t) !== false;
            const name = vendors.find((v) => v.id === t.vendor_id)?.name ?? vendorLabel(t);
            const cat = cats.find((c) => c.id === t.category_id)?.name;
            return (
              <li key={t.id} className="flex items-center gap-3 py-2.5">
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-md", debit ? "bg-loss-bg text-loss" : "bg-gain-bg text-gain")}>
                  {debit ? <ArrowUpRight size={15} weight="bold" /> : <ArrowDownLeft size={15} weight="bold" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{name}</span>
                  <span className="block truncate text-[12px] text-muted">{shortDate(t.occurred_at)} · {cat ?? "Uncategorised"} · {sourceLabel(t, accounts, cards)}</span>
                </span>
                <span className={cn("num shrink-0 text-[14px] font-semibold", debit ? "text-loss" : "text-gain")}>{debit ? "−" : "+"}{inr(t.amount_paise)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

const SLICES = ["var(--color-primary)", "var(--color-accent)", "var(--chart-invest)", "#5b74ad", "#b9a98a"];

/** What the period's spending went on: the four biggest categories and the rest. */
export function SpendDonut({ cashflow, className, linked }: { cashflow: Dashboard["cashflow"]; className?: string; linked?: boolean }) {
  const spend = cashflow.dests.filter((f) => f.tone === "spend" || f.tone === "discretionary").sort((a, b) => b.paise - a.paise);
  const rest = spend.slice(4).reduce((t, f) => t + f.paise, 0);
  const slices = [...spend.slice(0, 4).map((f) => ({ name: f.name, paise: f.paise })), ...(rest > 0 ? [{ name: "Everything else", paise: rest }] : [])];
  const total = slices.reduce((t, s) => t + s.paise, 0);
  let acc = 0;
  // A CSS ring rather than SVG arcs, so the grain can lie over it.
  const ring = slices.map((s, i) => { const from = acc; acc += (s.paise / total) * 100; return `${SLICES[i]} ${from}% ${acc}%`; }).join(", ");
  return (
    <Card title="Spending" className={className} action={linked && <Link href="/reports?tab=spending" className={more}>Full report</Link>}>
      {total === 0 ? <EmptyState>No spending in this period</EmptyState> : (
        <>
          <div className="relative mx-auto size-36">
            <div aria-hidden className="size-full rounded-full [mask:radial-gradient(farthest-side,transparent_76%,#000_77%)]" style={{ background: `var(--grain), conic-gradient(${ring})` }} />
            <div className="num absolute inset-0 grid place-items-center text-[15px] font-semibold">{whole(total)}</div>
          </div>
          <ul className="mt-4 space-y-2 text-[13px]">
            {slices.map((s, i) => (
              <li key={s.name} className="flex items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: SLICES[i] }} />
                <span className="min-w-0 flex-1 truncate text-sub">{s.name}</span>
                <span className="num">{inr(s.paise)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

/** The next seven days, then the standing commitments. */
export function ComingUp({ d, copilot, className }: { d: Dashboard; copilot?: CopilotOverview; className?: string }) {
  const u = d.upcoming, w = copilot?.week;
  const standing: { label: string; value: string; href: string }[] = [
    ...(u.salaryPaise > 0 ? [{ label: `Salary in ${u.daysToSalary} days`, value: inr(u.salaryPaise), href: "/profile" }] : []),
    ...(u.sipMonthlyPaise > 0 ? [{ label: u.nextSip ? `SIPs · next in ${u.nextSip.days}d` : "SIPs", value: `${inr(u.sipMonthlyPaise)} / mo`, href: "/portfolio?tab=funds" }] : []),
    ...(u.emiActive ? [{ label: u.nextEmi ? `EMIs · next in ${u.nextEmi.days}d` : "EMIs", value: `${inr(u.emiMonthlyPaise)} / mo`, href: "/emis" }] : []),
    ...(d.mandates.due.length ? [{ label: "Mandates · 90 days", value: inr(d.mandates.next90Paise), href: "/mandates" }] : []),
  ];
  return (
    <Card title="Coming up" className={className} action={<CalendarDots size={16} className="text-muted" />}>
      {!w?.events.length ? <p className="text-[13px] text-muted">Nothing dated in the next 7 days.</p> : (
        <ul className="-mt-2 divide-y divide-line-soft text-[13px]">
          {w.events.slice(0, 5).map((e) => (
            <li key={`${e.name}-${e.date}`} className="flex items-center gap-3 py-2">
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{e.name}</span><span className="text-[12px] text-muted">{shortDate(e.date)}</span></span>
              <span className={cn("num shrink-0 font-medium", e.paise > 0 && "text-gain")}>{inr(Math.abs(e.paise))}</span>
            </li>
          ))}
        </ul>
      )}
      {w && !w.aboveBuffer && <p className="mt-2 text-[12px] text-loss">Balance dips to {whole(w.lowestPaise)} on {shortDate(w.lowestDate)}, below your buffer.</p>}
      {standing.length > 0 && (
        <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-[12px]">
          {standing.map((s) => <li key={s.label}><Link href={s.href} className="flex justify-between gap-3 text-muted hover:text-ink"><span>{s.label}</span><span className="num text-ink">{s.value}</span></Link></li>)}
        </ul>
      )}
    </Card>
  );
}
