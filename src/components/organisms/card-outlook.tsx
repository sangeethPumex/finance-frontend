import { CheckCircle, WarningOctagon } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";
import type { CardAnalytics } from "@/lib/api";
import { BAND_TONE, TONE_TEXT, band, type Tone } from "@/lib/card-insights";
import { shortDate } from "@/lib/dates";
import { inr } from "@/lib/money";

const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });
const CONF = { low: "Early estimate: few days of data", medium: "Estimate, if the pace holds", high: "Estimate, if the pace holds" } as const;
/** Cash left after the bills counts as comfortable only with a buffer: a quarter of what is due. */
const BUFFER = 0.25;

/** One focal figure per panel (tone says what it means), then quieter supporting rows. */
function Panel({ title, value, tone = "muted", note, children }: { title: string; value: string; tone?: Tone; note?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col border border-line bg-surface p-4 sm:p-5">
      <h3 className="text-[13px] font-medium text-secondary">{title}</h3>
      <div className={cn("num mt-2 text-[28px] font-semibold leading-none tracking-tight", tone !== "muted" && TONE_TEXT[tone])}>{value}</div>
      {note && <p className="mt-1.5 text-[12px] leading-snug text-secondary">{note}</p>}
      {children && <div className="mt-3 border-t border-line-soft pt-3 text-[12px]">{children}</div>}
    </div>
  );
}

const Row = ({ k, v, cls }: { k: string; v: string; cls?: string }) => <div className="flex justify-between gap-3"><dt className="truncate text-secondary">{k}</dt><dd className={cn("num shrink-0 text-ink", cls)}>{v}</dd></div>;

/** Four forward-looking readings computed on the server: pace, cash cover, repayment record and committed instalments. Each says how much data is behind it. */
export function CardOutlook({ a }: { a: CardAnalytics }) {
  const { projection: p, deviation: d, history: h, cash: c, emi: e } = a;
  const noSpend = p.spent_paise <= 0;
  const cashTone: Tone = c.accounts === 0 || c.bills.length === 0 ? "muted" : !c.covered ? "critical" : c.left_paise < c.due_30d_paise * BUFFER ? "attention" : "positive";
  const record: Tone = h.statements === 0 ? "muted" : h.late > 0 ? "critical" : h.minimum > 0 ? "attention" : "positive";
  return (
    <section className="mt-6" aria-label="Outlook">
      <h2 className="mb-3 text-[18px] font-semibold">Outlook</h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Panel title={`${monthName(p.month)} month-end projection`} value={noSpend ? "–" : inr(p.projected_paise)}
          note={noSpend ? "No card spending recorded this month yet." : <><span className={p.confidence === "low" ? "text-attention" : undefined}>{CONF[p.confidence]}</span>. From card transactions recorded this month, not statement totals.</>}>
          {!noSpend && <dl className="space-y-1">
            {d.months > 1 && <div className="flex justify-between gap-3"><dt className="text-secondary">{monthName(`${d.latest_month}`)} vs earlier</dt>
              <dd className={cn("num shrink-0 font-medium", d.unusual ? "text-attention" : "text-ink")}>{d.vs_mean_pct >= 0 ? "+" : "−"}{Math.abs(d.vs_mean_pct).toFixed(0)}%{d.unusual ? " · unusual" : ""}</dd></div>}
            {d.enough_months && <Row k="Usual month" v={inr(d.mean_paise)} />}
            <Row k={`Spent in ${p.days_elapsed} of ${p.days_in_month} days`} v={inr(p.spent_paise)} />
            <Row k="Daily pace" v={inr(p.daily_paise)} />
          </dl>}
        </Panel>

        <Panel title="Cash against bills, next 30 days" value={c.accounts === 0 ? "–" : c.covered ? inr(c.left_paise) : `−${inr(c.short_paise)}`} tone={cashTone}
          note={c.accounts === 0 || c.bills.length === 0 ? c.note : c.covered ? (cashTone === "attention" ? "left after paying every bill due: a narrow margin" : "left after paying every bill due") : "short of what is due"}>
          {c.bills.length > 0 && <dl className="space-y-1">
            <Row k="Account balances" v={inr(c.cash_paise)} />
            <Row k="Bills due" v={inr(c.due_30d_paise)} />
            {c.bills.map((b) => <div key={b.card_id} className="flex items-center justify-between gap-3"><dt className="min-w-0 truncate text-secondary">{b.name} · {shortDate(b.due_date)}</dt>
              <dd className={cn("flex shrink-0 items-center gap-1 text-[12px] font-medium", b.covered ? "text-positive" : "text-critical")}>{b.covered ? <CheckCircle size={13} weight="bold" aria-hidden /> : <WarningOctagon size={13} weight="bold" aria-hidden />}{b.covered ? "Covered" : "Not covered"}</dd></div>)}
          </dl>}
        </Panel>

        <Panel title="Payment record" value={h.statements === 0 ? "–" : `${Math.round(h.full_pct)}%`} tone={record}
          note={h.statements === 0 ? "No past bill has reached its due date with a statement on file." : `paid in full by the due date, across ${h.statements} statement${h.statements === 1 ? "" : "s"}`}>
          {h.statements > 0 && <dl className="space-y-1">
            <Row k="Paid in full" v={String(h.full)} cls={h.full > 0 ? "text-positive" : undefined} />
            <Row k="Minimum only" v={String(h.minimum)} cls={h.minimum > 0 ? "text-attention" : undefined} />
            <Row k="Missed the due date" v={String(h.late)} cls={h.late > 0 ? "text-critical" : undefined} />
            {h.avg_days_early !== null && <Row k="Usually paid" v={h.avg_days_early >= 1 ? `${Math.round(h.avg_days_early)} days early` : "on the due day"} cls={h.avg_days_early >= 1 && h.late === 0 ? "text-positive" : undefined} />}
            {h.interest_paise > 0 && <Row k="Interest and fees charged" v={inr(h.interest_paise)} cls="text-critical" />}
          </dl>}
          {h.statements > 0 && <p className="mt-2 text-[11px] text-secondary">From payments recorded here. <span className="font-medium">A payment not recorded counts as missing.</span></p>}
        </Panel>

        <Panel title="Outstanding, EMI-adjusted" value={e.outstanding_paise > 0 ? inr(e.regular_paise) : "–"} note={e.outstanding_paise > 0 ? "excluding instalments already committed" : "Nothing outstanding."}>
          {e.outstanding_paise > 0 && <dl className="space-y-1">
            <Row k="Total outstanding" v={inr(e.outstanding_paise)} />
            <Row k="Committed to EMIs" v={e.emi_left_paise > 0 ? `${inr(e.emi_left_paise)} · ${Math.round(e.committed_share * 100)}%` : "None linked"} cls={e.emi_left_paise > 0 ? "text-informational" : undefined} />
            {e.emi_monthly_paise > 0 && <Row k="Instalments each month" v={inr(e.emi_monthly_paise)} />}
            {e.utilisation_ex_emi !== undefined && e.emi_left_paise > 0 && <Row k="Utilisation without EMIs" v={`${(e.utilisation_ex_emi * 100).toFixed(1)}%`} cls={TONE_TEXT[BAND_TONE[band(e.utilisation_ex_emi)]]} />}
          </dl>}
        </Panel>
      </div>
    </section>
  );
}
