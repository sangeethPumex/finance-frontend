"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowSquareOut, CaretDown, CheckCircle, CreditCard, HandCoins, LinkSimple, PencilSimple, Plus, Receipt, Trash, UploadSimple, Wallet, Warning } from "@phosphor-icons/react";
import { api, useAct, useCardActivity, useCardPayments, useAccounts, type BillPoint, type Card } from "@/lib/api";
import { TONE_TEXT, URGENCY_CLS, knowledge, urgency, varianceTone } from "@/lib/card-insights";
import { cn } from "@/lib/cn";
import { shortDate } from "@/lib/dates";
import { inr } from "@/lib/money";
import { Button } from "../atoms";
import { Meter, Modal, SectionTitle, Tabs } from "../molecules";
import { CardFace } from "./card-face";
import { CardStatementDialog } from "./card-statement-dialog";
import { RecordPaymentDialog } from "./record-payment-dialog";

const rs = (n: number) => inr(Math.round(n * 100));
const inDays = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

/** Green under 30% of the limit, amber to 70%, red beyond: the bands credit scores care about. */
const tone = (u?: number) => (u === undefined || u < 0.3 ? "good" : u < 0.7 ? "warn" : "bad") as "good" | "warn" | "bad";
const kindLabel = (c: Card) => (c.kind === "paylater" ? "Pay later" : "Credit card");

/** The date of the next statement, from the days left to the billing day. */
export const nextStatement = (c: Card) => (c.days_to_billing === undefined ? undefined : new Date(Date.now() + c.days_to_billing * 864e5).toISOString());

/** Where the last bill stands, in words and colour. Null when the card has no statement to track. */
export function dueStatus(c: Card): { label: string; cls: string; open: boolean } | null {
  const st = c.statement;
  if (!st) return null;
  switch (st.status) {
    case "paid": return { label: "Paid", cls: URGENCY_CLS.paid, open: false };
    case "no_due": return { label: "Nothing due", cls: "text-secondary", open: false };
    case "overdue": return { label: `Overdue by ${-st.days_to_due} day${st.days_to_due === -1 ? "" : "s"}`, cls: URGENCY_CLS.overdue, open: true };
    case "partial": return { label: "Partly paid", cls: "text-attention", open: true };
    default: return { label: `Due ${inDays(st.days_to_due)}`, cls: URGENCY_CLS[urgency(st.days_to_due, st.status)], open: true };
  }
}

function Figure({ label, value, sub, cls }: { label: string; value: string; sub?: string; cls?: string }) {
  return <div className="min-w-0"><div className="text-[12px] text-muted">{label}</div><div className={cn("num mt-1 text-[20px] font-semibold leading-tight", cls)}>{value}</div>{sub && <div className="mt-0.5 text-[12px] text-muted">{sub}</div>}</div>;
}

const fill = { good: "bg-positive", warn: "bg-attention", bad: "bg-critical" } as const;
const text = { good: "text-positive", warn: "text-attention", bad: "text-critical" } as const;
const ago = (iso: string) => { const n = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5); return n <= 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`; };

/** The last statements' spends as a thin line, oldest to newest. Needs two statements to say anything. */
function Trend({ points }: { points: number[] }) {
  if (points.length < 2) return <span className="text-[12px] text-secondary">Not enough statements</span>;
  const hi = Math.max(...points, 1), W = 88, H = 22;
  const pts = points.map((v, i) => `${((i / (points.length - 1)) * W).toFixed(1)},${(H - 2 - (v / hi) * (H - 4)).toFixed(1)}`);
  const prev = points[points.length - 2], up = points[points.length - 1] > prev;
  const t = varianceTone(prev > 0 ? ((points[points.length - 1] - prev) / prev) * 100 : undefined), stroke = t === "attention" ? "#b47b21" : t === "positive" ? "#24825f" : "#1c1c1b";
  return (
    <span className="flex items-center gap-2"><svg width={W} height={H} aria-hidden><polyline points={pts.join(" ")} fill="none" stroke={stroke} strokeWidth={1.5} strokeLinejoin="round" /><circle cx={W} cy={Number(pts[pts.length - 1].split(",")[1])} r={2.5} fill={stroke} /></svg>
      <span className={cn("text-[12px]", t === "muted" ? "text-secondary" : cn("font-medium", TONE_TEXT[t]))}>{up ? "Up" : "Down"} on last statement</span></span>
  );
}

/** One card: a compact face, then the money. "Nothing due" and "we don't know what is due" are told apart: a card without a verified statement shows its figures as unverified. */
export function CardTile({ card: c, bills = [], onEdit, onUpload, onPay, defaultOpen = false }: { card: Card; bills?: BillPoint[]; onEdit: () => void; onUpload: () => void; onPay: () => void; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const hasLimit = !!c.limit_paise, st = c.statement, ds = dueStatus(c), next = nextStatement(c), know = knowledge(c);
  const shared = c.shared_cards.length > 0, verified = know === "verified", owes = !!(st && ds?.open);
  const trend = bills.filter((b) => b.card_id === c.id).sort((a, b) => a.date.localeCompare(b.date)).slice(-6).map((b) => b.spends_paise);
  const u = c.utilisation ?? 0;

  return (
    <div className="flex flex-col border border-line bg-surface">
      <button type="button" aria-haspopup="dialog" aria-label={`${c.name} details`} onClick={() => setOpen(true)} className="block w-full p-4 pb-0 text-left transition-colors hover:bg-hover/40">
        <CardFace card={c} height={104} />
        <div className="flex items-baseline justify-between gap-3 pt-3.5">
          <span className="truncate text-[16px] font-semibold">{c.name}</span>
          <span className={cn("shrink-0 text-[12px] font-medium", verified ? (ds?.cls ?? "text-secondary") : "text-attention")}>
            {verified ? (ds?.label ?? "Statement verified") : know === "stale" ? "Statement needs updating" : "Statement missing"}</span>
        </div>
        <div className="text-[12px] text-secondary">{kindLabel(c)}{c.last4 ? ` · ${c.last4}` : ""}</div>

        <div className="mt-3 grid grid-cols-2 gap-4">
          <div className="min-w-0"><div className="text-[12px] text-muted">Outstanding</div>
            {!verified && c.used_paise === 0
              ? <div className="num mt-0.5 text-[22px] font-medium leading-tight text-unverified" title="Unknown, not zero">–</div>
              : <div className={cn("num mt-0.5 text-[22px] font-semibold leading-tight", !verified && "font-medium text-unverified")}>{inr(c.used_paise)}</div>}
            <div className={cn("text-[12px]", verified ? "text-secondary" : "text-attention")}>{verified ? (shared ? "this card only" : "From statement") : c.used_paise === 0 ? "Unknown until a statement is uploaded" : "Estimate, not verified"}</div></div>
          <div className="min-w-0"><div className="text-[12px] text-muted">Next payment</div>
            {!verified && !owes ? <><div className="mt-0.5 text-[22px] font-medium leading-tight text-unverified">Unknown</div><div className="text-[12px] text-attention">Upload a statement</div></>
              : owes ? <><div className="num mt-0.5 text-[22px] font-semibold leading-tight">{inr(st!.unpaid_paise)}</div><div className={cn("text-[12px] font-medium", ds!.cls)}>{ds!.label} · <span className="font-normal">{shortDate(st!.due_date)}</span></div></>
              : <><div className="mt-0.5 flex items-center gap-1 text-[22px] font-medium leading-tight text-positive"><CheckCircle size={18} weight="bold" aria-hidden />Nothing due</div><div className="text-[12px] text-secondary">{ds?.label === "Paid" ? "Paid in full" : "Confirmed by statement"}</div></>}
          </div>
        </div>

        {hasLimit ? (
          <div className="mt-3.5">
            <div className="h-1 w-full bg-tint" role="progressbar" aria-label="Utilisation" aria-valuenow={Math.round(u * 100)} aria-valuemin={0} aria-valuemax={100}><div className={cn("h-full", fill[tone(u)])} style={{ width: `${Math.min(u, 1) * 100}%` }} /></div>
            <div className="num mt-1.5 flex justify-between text-[12px] text-muted"><span><span className={cn("font-medium", text[tone(u)])}>{(u * 100).toFixed(1)}%</span> {shared ? "of shared limit" : "utilised"}</span><span><span className="text-ink">{inr(c.available_paise ?? 0)}</span> available of {inr(c.limit_paise!)}</span></div>
          </div>
        ) : <div className="mt-3.5 text-[12px] text-muted">No limit set: add one to see utilisation.</div>}

        <dl className="mt-3.5 space-y-1.5 border-t border-line-soft py-3 text-[12px]">
          <div className="flex justify-between gap-3"><dt className="text-muted">Next statement</dt><dd className="num font-medium">{next ? shortDate(next) : "Not set"}</dd></div>
          <div className="flex items-center justify-between gap-3"><dt className="text-muted">Spend trend</dt><dd><Trend points={trend} /></dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Last verified</dt><dd className={cn("font-medium", verified ? "" : "text-attention")}>{st?.imported ? `Statement of ${shortDate(st.to)} · ${ago(st.to)}` : "Never"}</dd></div>
        </dl>
      </button>
      <div className="mt-auto flex flex-wrap gap-2 border-t border-line-soft px-4 py-3">
        <Button size="sm" variant={verified ? "ghost" : "solid"} icon={UploadSimple} onClick={onUpload}>{verified ? "Upload statement" : know === "stale" ? "Update statement" : "Upload statement"}</Button>
        {owes && <Button size="sm" variant="ghost" onClick={onPay}>Record payment</Button>}
      </div>
      {open && <CardDetail card={c} onEdit={() => { setOpen(false); onEdit(); }} onClose={() => setOpen(false)} />}
    </div>
  );
}

type Step = { date: string; title: string; sub: string; done: boolean };

/** The bill's life: statement, payments, the deadline, the next statement. Built from the statement and the payments since it. */
function Timeline({ card: c, payments }: { card: Card; payments: { at: string; amount_paise: number; from: string }[] }) {
  const st = c.statement, next = nextStatement(c);
  if (!st) return null;
  const steps: Step[] = [{ date: st.to, title: "Statement generated", sub: `Statement amount ${inr(st.billed_paise)}`, done: true }];
  for (const p of payments.filter((p) => p.at.slice(0, 10) >= st.to)) steps.push({ date: p.at, title: "Payment recorded", sub: `${inr(p.amount_paise)}${p.from ? ` from ${p.from}` : ""}`, done: true });
  steps.push({ date: st.due_date, title: "Payment deadline", sub: st.unpaid_paise > 0 ? `${inr(st.unpaid_paise)} remaining` : "Nothing remaining", done: st.unpaid_paise === 0 || st.days_to_due < 0 });
  if (next) steps.push({ date: next, title: "Next statement", sub: "Next billing cycle starts", done: false });
  steps.sort((a, b) => a.date.localeCompare(b.date));
  return (
    <ol className="relative ml-1.5 space-y-4 border-l border-line pl-5">
      {steps.map((s, i) => (
        <li key={i} className="relative">
          <span className={cn("absolute -left-[26px] top-1 size-2.5 rounded-full border-2 bg-surface", s.done ? "border-ink bg-ink" : "border-strong")} aria-hidden />
          <div className="flex items-baseline justify-between gap-3"><span className="text-[13px] font-medium">{s.title}</span><span className="num text-[12px] text-muted">{shortDate(s.date)}</span></div>
          <div className="num text-[12px] text-muted">{s.sub}</div>
        </li>
      ))}
    </ol>
  );
}

type Tab = "overview" | "transactions";
type Kind = "all" | "spends" | "credits";

/** Everything on the card: spends, refunds and payments, newest first, grouped by month. Rows read from a statement carry a badge. */
function CardTransactions({ card: c }: { card: Card }) {
  const { data, isLoading, error } = useCardActivity(c.id, 200);
  const [kind, setKind] = useState<Kind>("all");
  if (isLoading) return <p className="text-[13px] text-muted">Loading…</p>;
  if (error) return <p className="text-[13px] text-down">{error.message}</p>;
  const all = data ?? [];
  if (!all.length) return <p className="text-[13px] text-muted">No transactions on this card yet.{!c.last4 && " Add its last 4 digits so SMS can be matched."}</p>;
  const spends = all.filter((a) => a.kind === "purchase"), credits = all.filter((a) => a.kind !== "purchase");
  const sum = (l: typeof all) => l.reduce((t, a) => t + a.amount_paise, 0);
  const shown = kind === "all" ? all : kind === "spends" ? spends : credits;
  const months: { key: string; label: string; items: typeof all }[] = [];
  for (const a of shown) {
    const d = new Date(a.at), key = d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7), g = months[months.length - 1];
    if (g?.key === key) g.items.push(a); else months.push({ key, label: d.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" }), items: [a] });
  }
  return (
    <div>
      <div className="grid grid-cols-3 gap-3 border-b border-line pb-4">
        <Figure label="Spent" value={inr(sum(spends))} sub={`${spends.length} transaction${spends.length === 1 ? "" : "s"}`} />
        <Figure label="Refunds and payments" value={inr(sum(credits))} cls="text-up" sub={`${credits.length} transaction${credits.length === 1 ? "" : "s"}`} />
        <Figure label="Net" value={inr(sum(spends) - sum(credits))} sub="spent minus credits" />
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <Tabs<Kind> value={kind} items={[{ value: "all", label: "All" }, { value: "spends", label: "Spends" }, { value: "credits", label: "Credits" }]} onChange={setKind} />
        <Link href="/transactions" className="flex items-center gap-1 text-[11px] font-medium text-muted hover:text-ink">Transactions page<ArrowSquareOut size={12} /></Link>
      </div>
      {months.map((m) => (
        <div key={m.key}>
          <div className="mt-4 bg-tint px-3 py-1.5 text-[12px] font-semibold">{m.label}</div>
          <ul className="divide-y divide-line-soft">
            {m.items.map((a) => (
              <li key={a.id} className={cn("flex items-center justify-between gap-3 px-3 py-2.5 text-[13px]", a.kind === "payment" && "border-l-2 border-repaid bg-repaid-bg")}>
                <span className="min-w-0">
                  <span className="flex items-center gap-2"><span className="truncate font-medium">{a.vendor}</span>
                    {a.kind === "payment" && <Link href="/transactions" title="Linked to a bank transaction" className="shrink-0 bg-repaid px-1.5 py-0.5 text-[10px] font-medium text-white">Repaid · view transaction</Link>}
                    {a.imported && <span className="shrink-0 bg-tint px-1.5 py-0.5 text-[10px] font-medium text-muted">Statement</span>}
                    {a.needs_review && <span className="shrink-0 bg-warn/10 px-1.5 py-0.5 text-[10px] font-medium text-warn">Review</span>}</span>
                  <span className="block truncate text-[11px] text-muted">{shortDate(a.at)} · {a.kind === "payment" ? `Card payment${a.source ? ` · ${a.source}` : ""}` : a.kind === "refund" ? "Refund" : a.category || "Uncategorised"}</span>
                </span>
                <span className={cn("num shrink-0 font-semibold", a.kind === "purchase" ? "text-ink" : a.kind === "payment" ? "text-repaid" : "text-up")}>{a.kind === "purchase" ? "−" : "+"}{inr(a.amount_paise)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function CardDetail({ card: c, onEdit, onClose }: { card: Card; onEdit: () => void; onClose: () => void }) {
  const act = useAct();
  const [tab, setTab] = useState<Tab>("overview");
  const [paying, setPaying] = useState(false);
  const [uploading, setUploading] = useState(false);
  const pays = useCardPayments(c.id), activity = useCardActivity(c.id), accounts = useAccounts().data ?? [];
  const st = c.statement, ds = dueStatus(c), hasLimit = !!c.limit_paise, shared = c.shared_cards.length > 0;
  const Icon = c.kind === "paylater" ? HandCoins : CreditCard;
  const from = (p: { account_id?: string; bank?: string; account_last4?: string }) => accounts.find((a) => a.id === p.account_id)?.name ?? (p.bank ? `${p.bank}${p.account_last4 ? ` ••${p.account_last4}` : ""}` : "");
  const list = (pays.data ?? []).map((p) => ({ ...p, from: from(p) }));
  const remove = (id: string) => act(() => api(`/cards/${c.id}/payments/${id}`, { method: "DELETE" }), { ok: "Payment removed" });

  return (
    <Modal title={c.name} subtitle={`${kindLabel(c)}${c.bank ? ` · ${c.bank}` : ""}${c.last4 ? ` · ••${c.last4}` : ""}`} icon={Icon} wide onClose={onClose}>
      <div className="mb-5"><Tabs<Tab> value={tab} items={[{ value: "overview", label: "Overview" }, { value: "transactions", label: "Transactions" }]} onChange={setTab} /></div>
      {tab === "transactions" ? <CardTransactions card={c} /> : <>
      <div className="grid gap-6 md:grid-cols-[minmax(0,260px)_1fr] md:gap-8">
        <CardFace card={c} height={150} />
        <div>
          <div className="grid grid-cols-2 gap-4">
            <div><div className="text-[12px] text-muted">Current outstanding</div><div className="num mt-1 text-[28px] font-semibold leading-none">{inr(c.used_paise)}</div><div className="mt-1.5 text-[11px] text-muted">{c.used_source === "statement" && st ? `Statement of ${shortDate(st.to)}, plus activity since` : c.used_source === "manual" ? "As you entered it" : "Estimated from your transactions"}</div></div>
            {hasLimit && <div><div className="text-[12px] text-muted">Available limit</div><div className="num mt-1 text-[28px] font-semibold leading-none text-up">{inr(c.available_paise ?? 0)}</div></div>}
          </div>
          {hasLimit && (
            <div className="mt-4">
              <Meter ratio={c.utilisation ?? 0} tone={tone(c.utilisation)} />
              <div className="num mt-1.5 flex justify-between text-[12px] text-muted"><span>{Math.round((c.utilisation ?? 0) * 100)}% utilised</span><span>{inr(c.limit_paise!)} {shared ? "shared limit" : "limit"}</span></div>
              {shared && <p className="mt-1 text-[12px] text-muted">Shared with {c.shared_cards.join(", ")}. Available credit is for the whole group.</p>}
            </div>
          )}
        </div>
      </div>

      <section className="mt-6 border border-line p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[12px] text-muted">{st ? `${st.imported ? "Statement" : "Estimated bill"} of ${shortDate(st.to)}` : "Statement"}</div>
            <div className={cn("mt-0.5 text-[16px] font-semibold", ds?.cls)}>{ds ? (ds.open ? ds.label : ds.label === "Paid" ? "Paid, nothing due" : ds.label) : "No statement yet"}</div>
          </div>
          <div className="flex gap-2"><Button variant="ghost" icon={UploadSimple} onClick={() => setUploading(true)}>Upload statement</Button><Button icon={Plus} onClick={() => setPaying(true)}>Record payment</Button></div>
        </div>
        {st ? (
          <>
            <div className="mt-4 grid grid-cols-3 gap-3">
              <Figure label="Bill amount" value={inr(st.billed_paise)} sub={`due by ${shortDate(st.due_date)}`} />
              <Figure label="Paid since" value={inr(st.paid_paise)} cls={st.paid_paise > 0 ? "text-up" : undefined} sub={`on or after ${shortDate(st.to)}`} />
              <Figure label="Left to pay" value={inr(st.unpaid_paise)} cls={st.status === "overdue" ? "text-down" : st.unpaid_paise > 0 ? "text-warn" : "text-up"} sub={st.unpaid_paise > 0 && st.min_due_paise > 0 ? `minimum ${inr(st.min_due_paise)}` : undefined} />
            </div>
            {st.breakdown && (
              <dl className="mt-4 space-y-1 border-t border-line-soft pt-3 text-[12px]">
                {([["Opening balance", st.breakdown.opening_paise, ""], ["New spends", st.breakdown.spends_paise, "+"], ["Interest and fees", st.breakdown.charges_paise, "+"], ["Payments, refunds and credits", st.breakdown.credits_paise, "−"]] as const).map(([k, v, sign]) => (
                  <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{sign && `${sign} `}{k}</dt><dd className="num font-medium">{inr(v)}</dd></div>
                ))}
                <div className="flex justify-between gap-3 border-t border-line-soft pt-1 font-semibold"><dt>= Bill amount</dt><dd className="num">{inr(st.billed_paise)}</dd></div>
              </dl>
            )}
            {st.stale && <p className="mt-3 flex items-center gap-1.5 text-[12px] text-warn"><Warning size={13} weight="bold" />A newer statement should be out. Upload it so the bill and the outstanding stay exact.</p>}
            {!st.imported && <p className="mt-3 text-[12px] text-muted">This bill is estimated from your transactions and ignores any balance carried over. Upload the statement PDF for the exact figures.</p>}
          </>
        ) : <p className="mt-3 text-[12px] text-muted">Upload the statement PDF to see the exact bill, or set the billing date and last date to pay on this card to track each statement.</p>}
      </section>

      {st && <div className="mt-6"><SectionTitle icon={Receipt}>Statement timeline</SectionTitle><Timeline card={c} payments={list} /></div>}

      <div className="mt-6">
        <SectionTitle icon={Wallet} action={<Link href="/transactions" className="flex items-center gap-1 text-[11px] font-medium text-muted hover:text-ink">All transactions<ArrowSquareOut size={12} /></Link>}>Recent card activity</SectionTitle>
        {activity.isLoading ? <p className="text-[13px] text-muted">Loading…</p> : !activity.data?.length ? <p className="text-[13px] text-muted">No spends or payments linked to this card yet.{!c.last4 && " Add its last 4 digits so SMS can be matched."}</p> : (
          <ul className="divide-y divide-line-soft">
            {activity.data.map((a) => (
              <li key={a.id} className={cn("flex items-center justify-between gap-3 py-2 text-[13px]", a.kind === "payment" && "border-l-2 border-repaid bg-repaid-bg px-2")}>
                <span className="min-w-0"><span className="block truncate font-medium">{a.vendor}{a.kind === "payment" && <span className="ml-2 bg-repaid px-1.5 py-0.5 text-[10px] font-medium text-white">Repaid</span>}</span><span className="block text-[11px] text-muted">{shortDate(a.at)} · {a.kind === "purchase" ? "Purchase" : a.kind === "refund" ? "Refund" : `Card payment${a.source ? ` · ${a.source}` : ""}`}</span></span>
                <span className={cn("num shrink-0 font-semibold", a.kind === "purchase" ? "text-ink" : a.kind === "payment" ? "text-repaid" : "text-up")}>{a.kind === "purchase" ? "−" : "+"}{inr(a.amount_paise)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-6">
        <SectionTitle icon={Receipt}>Payment history</SectionTitle>
        {pays.isLoading ? <p className="text-[13px] text-muted">Loading…</p> : pays.error ? <p className="text-[13px] text-down">{pays.error.message}</p> : !list.length ? (
          <p className="text-[13px] text-muted">No payments yet. Record one above, or mark a bank transaction as &ldquo;Credit card payments&rdquo; and pick this card.</p>
        ) : (
          <ul className="divide-y divide-line-soft">
            {list.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 border-l-2 border-repaid bg-repaid-bg px-2 py-2 text-[13px]">
                <span className="min-w-0"><span className="block font-medium">Paid on {shortDate(p.at)}{p.source === "transaction" && <Link href="/transactions" title="Linked bank transaction" className="ml-2 bg-repaid px-1.5 py-0.5 text-[10px] font-medium text-white">Linked transaction</Link>}</span><span className="block truncate text-[11px] text-muted">{p.source === "manual" ? "Recorded by you" : "From your bank SMS"}{p.from && ` · ${p.from}`}{p.note && ` · ${p.note}`}</span></span>
                <span className="flex shrink-0 items-center gap-2"><span className="num font-semibold text-repaid">{inr(p.amount_paise)}</span>
                  {p.source === "manual" && <button type="button" aria-label="Remove payment" onClick={() => remove(p.id)} className="grid size-7 place-items-center text-muted hover:text-down"><Trash size={14} /></button>}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <details className="group mt-6 border-t border-line pt-4 text-[13px]">
        <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">More details<CaretDown size={14} className="transition-transform group-open:rotate-180" /></summary>
        <dl className="mt-4 space-y-2">
          {([
            ["Statement date", c.billing_day ? `Day ${c.billing_day} of every month${c.days_to_billing !== undefined ? ` · ${inDays(c.days_to_billing)}` : ""}` : "Not set"],
            ["Last date to pay", c.due_day ? `Day ${c.due_day} of every month${c.days_to_due !== undefined ? ` · ${inDays(c.days_to_due)}` : ""}` : "Not set"],
            ["Cycle started", shortDate(c.cycle_start)],
            ["Paid since the statement", st ? inr(st.paid_paise) : "–"],
            ["Spends this cycle", `${inr(c.cycle_spent_paise)} · ${c.cycle_txns} transaction${c.cycle_txns === 1 ? "" : "s"}`],
            ...(shared ? [["Group outstanding", inr(c.group_used_paise ?? 0)]] as const : []),
            ...(st && st.unpaid_paise > 0 ? [[`Interest if only minimum is paid (${st.apr}% a year)`, inr(st.interest_if_min_paise)], ["Interest if unpaid", inr(st.interest_if_skipped_paise)]] as const : []),
          ] as const).map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="num text-right font-medium">{v}</dd></div>)}
        </dl>
        {c.linked_emis.length > 0 && (
          <div className="mt-4">
            <SectionTitle icon={LinkSimple} action={<Link href="/emis" className="flex items-center gap-1 text-[11px] font-medium text-muted hover:text-ink">Manage<ArrowSquareOut size={12} /></Link>}>Linked loans</SectionTitle>
            <ul className="divide-y divide-line-soft">
              {c.linked_emis.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2"><span className="font-medium">{e.name}{!e.active && <span className="ml-2 bg-tint px-1.5 py-0.5 text-[11px] text-muted">Closed</span>}</span><span className="num text-right">{rs(e.left)}<span className="block text-[11px] text-muted">{rs(e.monthly)}/mo</span></span></li>
              ))}
            </ul>
          </div>
        )}
        {!c.last4 && c.outstanding_paise === undefined && <p className="mt-4 bg-tint p-3 text-[12px] text-muted">No last 4 digits, so no SMS are linked and spends stay at zero. Add them, or enter the outstanding from your app.</p>}
      </details>
      </>}

      <div className="mt-6 flex border-t border-line pt-4"><Button variant="ghost" icon={PencilSimple} onClick={onEdit}>Edit card</Button></div>
      {paying && <RecordPaymentDialog card={c} onClose={() => setPaying(false)} />}
      {uploading && <CardStatementDialog card={c} onClose={() => setUploading(false)} />}
    </Modal>
  );
}
