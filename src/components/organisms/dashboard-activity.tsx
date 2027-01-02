"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, type CopilotEvent, type Dashboard, type Nudge, useAct, useBudgets, useCategories, useCopilot, useOutlook, useTransactions, useTxnName } from "@/lib/api";
import { cn } from "@/lib/cn";
import { shortDate } from "@/lib/dates";
import { type Finding, useFindings } from "@/lib/findings";
import { inr } from "@/lib/money";
import { isDebit } from "@/lib/txn";
import { useWeddingFinance } from "@/lib/wedding-finance";
import { Card } from "../molecules/card";
import { Menu, type MenuItem } from "../molecules/menu";
import { Skeleton } from "../molecules/skeleton";
import { COPILOT_KEYS } from "./copilot-panels";
import { AFFECTED } from "./findings-panel";

const whole = (paise: number) => inr(Math.round(paise / 100) * 100);
const more = "text-[12px] font-medium text-primary underline-offset-2 hover:underline";
const action = "inline-flex min-h-8 items-center text-[13px] font-medium text-primary underline underline-offset-4 hover:no-underline";
const midnight = (day: string) => new Date(`${day}T00:00:00`);

/** A section that sits on the page itself, under a rule, rather than in a box. */
function Section({ title, aside, className, children }: { title: string; aside?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("min-w-0", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-ink pb-2">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

// ---- Briefing ----

const SHOWN = 3;
type Tone = "bad" | "warn" | "info";
/** topic: two items on the same one say the same thing twice, so only the weightier is shown. */
type Item = { key: string; topic: string; tone: Tone; stake: number; title: string; body: string; primary?: React.ReactNode; menu?: MenuItem[] };
const RANK: Record<Tone, number> = { bad: 2, warn: 1, info: 0 };
const TOPIC: Record<string, string> = { cash_low: "cash", commitment: "cash", pace_cash: "cash", budget_forecast: "budget", category: "budget", card_cover: "card", card_due: "card" };

/** What deserves attention, worst first, three at most. Everything else the app noticed stays on Copilot. */
export function Briefing({ d, className }: { d: Dashboard; className?: string }) {
  const findings = useFindings(), copilot = useCopilot(), budgets = useBudgets(), categories = useCategories().data ?? [];
  const wedding = useWeddingFinance().data;
  const act = useAct([...AFFECTED, ...COPILOT_KEYS]);
  const router = useRouter();

  const answer = (f: Finding, a: "done" | "dismiss") => () => act(() => api(`/findings/${f.id}`, { method: "POST", body: { action: a } }));
  const nudge = (n: Nudge, a: "dismiss" | "acted" | "snooze", ok?: string) => () => act(() => api(`/copilot/nudges/${n.id}`, { method: "POST", body: { action: a } }), { ok });
  const go = (href: string, label: string, onClick?: () => void) => <Link href={href} onClick={onClick} className={action}>{label}</Link>;

  const items: Item[] = [];

  // Questions and suggestions can wait on Copilot; only warnings are pushed here.
  for (const f of findings.data?.items ?? []) {
    if (f.tone !== "bad" && f.tone !== "warn") continue;
    items.push({
      key: f.id, topic: TOPIC[f.kind] ?? f.id, tone: f.tone, stake: f.stake_paise, title: f.title, body: f.ai_note ? `${f.body} ${f.ai_note}` : f.body,
      primary: f.href && go(f.href, "Review"),
      menu: [
        { label: "Ask AI about this", onSelect: () => router.push(`/ai?q=${encodeURIComponent(`${f.title} ${f.body} What should I do?`)}`) },
        { label: "Mark done", onSelect: answer(f, "done") },
        { label: "Dismiss", onSelect: answer(f, "dismiss") },
      ],
    });
  }

  const n = copilot.data?.top;
  if (n && (n.tone === "bad" || n.tone === "warn" || n.kind === "big_spend")) {
    items.push({
      key: n.id, topic: TOPIC[n.kind] ?? n.id, tone: n.tone === "bad" ? "bad" : "warn", stake: n.stakePaise, title: n.title, body: n.body,
      primary: n.kind === "big_spend" ? <button type="button" className={action} onClick={nudge(n, "acted", "Logged as planned")}>It was planned</button>
        : n.actionHref && n.actionHref !== "/" ? go(n.actionHref, n.actionLabel ?? "Open", nudge(n, "acted")) : undefined,
      menu: [{ label: "Snooze for a day", onSelect: nudge(n, "snooze", "Snoozed for a day") }, { label: "Dismiss", onSelect: nudge(n, "dismiss") }],
    });
  }

  const w = copilot.data?.week;
  if (w && !w.aboveBuffer) {
    items.push({
      key: "week", topic: "cash", tone: w.lowestPaise < 0 ? "bad" : "warn", stake: d.position.cashPaise,
      title: w.lowestPaise < 0 ? "Cash may run out this week" : "Cash will dip below your buffer",
      body: `Your balance is projected at ${whole(w.lowestPaise)} on ${shortDate(w.lowestDate)}.`, primary: go("/copilot", "See the plan"),
    });
  }

  const tight = (budgets.data ?? []).filter((b) => b.level !== "ok").sort((a, b) => b.ratio - a.ratio);
  if (tight.length) {
    const b = tight[0], name = categories.find((c) => c.id === b.category_id)?.name ?? "A category";
    items.push({
      key: "budget", topic: "budget", tone: b.level === "over" ? "bad" : "warn", stake: Math.max(b.spent_paise - b.limit_paise, 0),
      title: b.spent_paise > b.limit_paise ? `${name} is ${inr(b.spent_paise - b.limit_paise)} over budget` : `${name} has used ${Math.round(b.ratio * 100)}% of its budget`,
      body: `${inr(b.spent_paise)} of ${inr(b.limit_paise)} spent this month.${tight.length > 1 ? ` ${tight.length - 1} other budget${tight.length === 2 ? " is" : "s are"} also close to the limit.` : ""}`,
      primary: go("/budgets", "Review budgets"),
    });
  }

  if (wedding && wedding.gapPaise < 0) {
    items.push({ key: "wedding", topic: "wedding", tone: "warn", stake: -wedding.gapPaise, title: `Wedding funding is short by ${inr(-wedding.gapPaise)}`, body: "What is set aside does not yet cover what is planned.", primary: go("/wedding-money", "Open Wedding Money") });
  }
  if (d.needsProfile) {
    items.push({ key: "profile", topic: "profile", tone: "info", stake: 0, title: "Your salary is not set", body: "Add your salary and investments to get runway and a daily safe amount.", primary: go("/profile", "Add them") });
  }

  const ranked = items.sort((a, b) => RANK[b.tone] - RANK[a.tone] || b.stake - a.stake).filter((x, i, all) => all.findIndex((y) => y.topic === x.topic) === i);
  const shown = ranked.slice(0, SHOWN);
  const waiting = findings.isPending || copilot.isPending || budgets.isPending;
  const failed = findings.error || copilot.error || budgets.error;
  const others = (findings.data?.items.length ?? 0) - shown.filter((x) => findings.data?.items.some((f) => f.id === x.key)).length;

  return (
    <Section title="Needs your attention" className={className} aside={<Link href="/copilot" className={more}>{others > 0 ? `${others} more on Copilot` : "Open Copilot"}</Link>}>
      {failed && <p role="alert" className="pt-3 text-[13px] text-muted">Some checks could not be loaded, so this list may be incomplete.</p>}
      {shown.length === 0 ? (
        waiting ? <div className="pt-4" role="status" aria-label="Loading"><Skeleton className="h-12 w-full" /></div>
          : !failed && <p className="pt-4 text-[14px] text-sub"><span className="mr-2 inline-block size-2 rounded-full bg-gain align-middle" aria-hidden />Nothing needs you right now.{w?.aboveBuffer ? " Cash stays above your buffer for the next 7 days." : ""}</p>
      ) : (
        <ul className="divide-y divide-line">
          {shown.map((x) => (
            <li key={x.key} className="flex gap-3 py-4">
              <span className={cn("mt-[7px] size-2 shrink-0 rounded-full", { bad: "bg-loss", warn: "bg-warn", info: "bg-info" }[x.tone])} role="img" aria-label={{ bad: "Urgent", warn: "Warning", info: "Note" }[x.tone]} />
              <div className="min-w-0 flex-1">
                <h3 className="text-[14px] font-semibold leading-snug">{x.title}</h3>
                <p className="mt-0.5 max-w-[62ch] text-[13px] text-sub">{x.body}</p>
                {x.primary && <div className="mt-1">{x.primary}</div>}
              </div>
              {x.menu && <div className="shrink-0 [&_button]:border-0"><Menu items={x.menu} label={`More actions: ${x.title}`} /></div>}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

// ---- Commitments ----

const KIND: Record<CopilotEvent["kind"], { label: string; href: string }> = {
  salary: { label: "Expected income", href: "/profile" }, mandate: { label: "Bill", href: "/mandates" }, emi: { label: "EMI", href: "/emis" },
  sip: { label: "SIP", href: "/portfolio?tab=funds" }, card: { label: "Card", href: "/cards" }, renewal: { label: "Renewal", href: "/transactions" },
};
/** Far enough to always reach both the next pay day and the end of the month. */
const AHEAD = 45, ROWS = 6;

function Events({ title, events }: { title: string; events: CopilotEvent[] }) {
  const [all, setAll] = useState(false);
  if (!events.length) return null;
  const out = events.reduce((t, e) => t + Math.max(-e.paise, 0), 0);
  return (
    <div className="mt-5">
      <div className="flex justify-between gap-3 text-[12px] text-muted"><h3 className="font-medium">{title}</h3><span className="num">{inr(out)} out</span></div>
      <ul className="mt-1 divide-y divide-line-soft">
        {events.slice(0, all ? events.length : ROWS).map((e) => (
          <li key={`${e.kind}-${e.name}-${e.date}`}>
            <Link href={KIND[e.kind].href} className="flex items-center gap-3 py-2 hover:bg-hover">
              <span className="num w-12 shrink-0 text-[12px] text-sub">{e.offset === 0 ? "Today" : shortDate(midnight(e.date).toISOString())}</span>
              <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium">{e.name}</span>{!e.name.toLowerCase().includes(KIND[e.kind].label.toLowerCase()) && <span className="block text-[12px] leading-tight text-muted">{KIND[e.kind].label}</span>}</span>
              <span className={cn("num shrink-0 text-[14px] font-medium", e.paise > 0 && "text-gain")}>{e.paise > 0 ? "+" : ""}{inr(Math.abs(e.paise))}</span>
            </Link>
          </li>
        ))}
      </ul>
      {events.length > ROWS && <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className={cn(more, "mt-1 min-h-8")}>{all ? "Show fewer" : `Show ${events.length - ROWS} more`}</button>}
    </div>
  );
}

/** What the cash in hand still has to cover: each scheduled payment once, in date order. */
export function Commitments({ className }: { className?: string }) {
  const q = useOutlook(AHEAD);
  const o = q.data, events = o?.events ?? [];
  const now = new Date(), monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate();
  const pay = events.find((e) => e.kind === "salary");
  const until = Math.max(monthEnd, pay?.offset ?? 0, 7);
  const due = pay ? events.filter((e) => e.paise < 0 && e.offset < pay.offset).reduce((t, e) => t - e.paise, 0) : 0;
  const left = (o?.cashPaise ?? 0) - due;
  const soon = events.filter((e) => e.offset <= 7), later = events.filter((e) => e.offset > 7 && e.offset <= until);
  return (
    <Card title="Coming up" className={className} action={<Link href="/mandates" className={more}>All bills</Link>}>
      {q.error ? <p role="alert" className="text-[13px] text-muted">Upcoming payments could not be loaded: {q.error.message}</p>
        : !o ? <Skeleton className="h-64 w-full" />
        : (
          <>
            {pay && (
              <div className="-mt-1">
                <p className="text-[13px] text-sub">Committed before your salary on {shortDate(midnight(pay.date).toISOString())}</p>
                <p className="num text-[26px] font-semibold leading-tight tracking-tight">{inr(due)}</p>
                <p className={cn("num text-[12px]", left < 0 ? "text-loss" : "text-muted")}>
                  {left < 0 ? `${inr(-left)} more than the ${inr(o.cashPaise)} in your accounts` : `Leaves ${inr(left)} of your cash for everything else`}
                </p>
              </div>
            )}
            <Events title="Next 7 days" events={soon} />
            <Events title={until > monthEnd ? "After that, until payday" : "Later this month"} events={later} />
            {!soon.length && !later.length && <p className="mt-2 text-[13px] text-muted">No payments are scheduled.</p>}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[12px]">
              <span className="flex gap-3 text-muted">
                <Link href="/emis" className="hover:text-ink">EMIs</Link>
                <Link href="/portfolio?tab=funds" className="hover:text-ink">SIPs</Link>
                <Link href="/mandates" className="hover:text-ink">Mandates</Link>
              </span>
              <Link href="/copilot" className={more}>Check a purchase first</Link>
            </div>
          </>
        )}
    </Card>
  );
}

// ---- Recent activity ----

/** The last few transactions as a ledger. */
export function RecentActivity({ className }: { className?: string }) {
  const q = useTransactions({}, 5);
  const name = useTxnName();
  const categories = useCategories().data ?? [];
  return (
    <Section title="Recent activity" className={className} aside={<Link href="/transactions" className={more}>All transactions</Link>}>
      {q.error ? <p role="alert" className="pt-3 text-[13px] text-muted">{q.error.message}</p>
        : !q.data ? <div className="pt-3"><Skeleton className="h-44 w-full" /></div>
        : q.data.length === 0 ? <p className="pt-4 text-[13px] text-muted">No transactions yet.</p> : (
          <ul className="divide-y divide-line-soft">
            {q.data.map((t) => {
              const debit = isDebit(t) !== false;
              const category = categories.find((c) => c.id === t.category_id)?.name;
              return (
                <li key={t.id} className="flex items-baseline gap-3 py-2 text-[13px]">
                  <span className="num w-12 shrink-0 text-[12px] text-muted">{shortDate(t.occurred_at)}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{name(t)}</span>
                  {category && <span className="hidden max-w-[10rem] shrink-0 truncate text-[12px] text-muted sm:block">{category}</span>}
                  <span className={cn("num w-28 shrink-0 text-right text-[14px] font-medium", !debit && "text-gain")}>{debit ? "−" : "+"}{inr(t.amount_paise)}</span>
                </li>
              );
            })}
          </ul>
        )}
    </Section>
  );
}
