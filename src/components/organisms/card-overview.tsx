import { ArrowDown, ArrowUp } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";
import { BAND_FILL, BAND_LABEL, BAND_TONE, TONE_TEXT, URGENCY_CLS, summary, urgency, varianceTone, type Exposure, type Seg, type Spend } from "@/lib/card-insights";
import { shortDate } from "@/lib/dates";
import { inr } from "@/lib/money";

const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });

/** Segments and **emphasis** as inline text: the meaning-bearing words take weight and tone, the rest stays in the surrounding colour. */
export function Rich({ children }: { children: Seg[] | string }) {
  const segs: Seg[] = typeof children === "string" ? children.split("**").map((t, i) => (i % 2 ? { t, strong: true } : t)) : children;
  return <>{segs.map((g, i) => typeof g === "string" ? g : <span key={i} className={cn(g.strong ? "font-medium" : "", g.tone ? TONE_TEXT[g.tone] : g.strong && "text-ink")}>{g.t}</span>)}</>;
}

/** What the numbers mean, in a paragraph you can scan: the tone and weight sit on the figures, not the filler. */
export function CardSummary({ x, s }: { x: Exposure; s: Spend }) {
  const sum = summary(x, s);
  if (!sum) return null;
  return (
    <section aria-label="Summary" className="mb-6 border border-line bg-surface px-4 py-4 sm:px-6">
      <p className="max-w-[760px] text-[15px] leading-relaxed text-secondary"><Rich>{sum}</Rich></p>
    </section>
  );
}

function Primary({ label, value, valueCls, children, foot }: { label: string; value: string; valueCls?: string; children?: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col border border-line bg-surface p-4 sm:p-5">
      <div className="text-[13px] font-medium text-secondary">{label}</div>
      <div className={cn("num mt-2 text-[32px] font-semibold leading-none tracking-tight sm:text-[36px]", valueCls)}>{value}</div>
      {children}
      {foot && <div className="mt-auto border-t border-line-soft pt-3 text-[13px]">{foot}</div>}
    </div>
  );
}

/** Three questions, three cards: how much credit am I using, what do I owe and when, how am I spending against usual. */
export function CardKpis({ x, s, loading }: { x: Exposure; s: Spend; loading?: boolean }) {
  if (loading) return <div className="grid gap-4 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-[196px] animate-pulse border border-line bg-tint" />)}</div>;
  const next = x.dues[0];
  const { last } = s;
  const nextUrg = next && urgency(next.st.days_to_due, next.st.status);
  const vTone = varianceTone(s.vsAvg, s.partial);
  const peakHigh = !!s.peakTimes && s.peakTimes >= 1.5;
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-3">
        <Primary label="Credit utilisation" value={x.util === undefined ? "–" : `${(x.util * 100).toFixed(1)}%`} valueCls={x.band && TONE_TEXT[BAND_TONE[x.band]]}
          foot={x.util === undefined ? <span className="text-muted">Add limits to your cards to see this.</span> : <span className="num text-muted">{inr(x.used)} outstanding of {inr(x.limit)} total limit</span>}>
          {x.band && x.util !== undefined && (
            <>
              <div className="mt-3 h-1 w-full bg-tint" role="progressbar" aria-label="Credit utilisation" aria-valuenow={Math.round(x.util * 100)} aria-valuemin={0} aria-valuemax={100}><div className={cn("h-full", BAND_FILL[x.band])} style={{ width: `${Math.min(x.util, 1) * 100}%` }} /></div>
              <div className={cn("mt-2 mb-4 text-[13px] font-medium", TONE_TEXT[BAND_TONE[x.band]])}>{BAND_LABEL[x.band]}</div>
            </>
          )}
        </Primary>

        <Primary label="Outstanding bills" value={inr(x.owing)} valueCls={x.dues.some((d) => d.level === "overdue") ? "text-critical" : undefined}
          foot={next ? (
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-secondary">Next · <span className={cn("font-medium", URGENCY_CLS[nextUrg!])}>{shortDate(next.st.due_date)}</span> · {next.card.bank || next.card.name}</span>
              <span className="num shrink-0 text-[15px] font-semibold">{inr(next.st.unpaid_paise)}</span>
            </div>
          ) : <span className="text-secondary">{x.missing.length > 0 ? "Nothing known to be due. Some statements are missing." : "No statement is waiting to be paid."}</span>}>
          <div className="mt-3 mb-4 text-[13px] text-secondary">{x.dues.length === 0 ? "No upcoming payments" : `${x.dues.length} upcoming payment${x.dues.length === 1 ? "" : "s"}`}</div>
        </Primary>

        <Primary label={last ? `${monthLabel(last.m)} spending` : "Spending"} value={last ? inr(last.spend) : "–"}
          foot={last ? <span className="num text-secondary">Monthly average {inr(Math.round(s.avg))}{s.partial && <span className="text-attention"> · partial statement coverage</span>}</span> : <span className="text-secondary">Upload statements to see spending.</span>}>
          {last && (
            <div className={cn("mt-3 mb-4 flex items-center gap-1.5 text-[13px] font-medium", TONE_TEXT[vTone])}>
              {s.vsAvg === undefined ? <span className="text-secondary">Not enough months to compare</span> : <>
                {s.vsAvg <= 0 ? <ArrowDown size={14} weight="bold" aria-hidden /> : <ArrowUp size={14} weight="bold" aria-hidden />}
                <span className="num">{Math.abs(s.vsAvg).toFixed(1)}% {s.vsAvg <= 0 ? "below" : "above"} monthly average{s.partial && <span className="font-normal text-secondary"> · month incomplete</span>}</span></>}
            </div>
          )}
        </Primary>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 border border-line bg-tint/50 px-4 py-3 sm:px-5 lg:grid-cols-4">
        <Stat k="Available credit" v={x.limit > 0 ? inr(x.available) : "–"} sub="Borrowing capacity, not savings" />
        <Stat k="Total credit limit" v={x.limit > 0 ? inr(x.limit) : "–"} sub={`${x.creditCards} card${x.creditCards === 1 ? "" : "s"}`} />
        <Stat k={s.peak ? `Peak spending · ${new Date(`${s.peak.m}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" })}` : "Peak spending"} v={s.peak ? inr(s.peak.spend) : "–"}
          sub={peakHigh ? <span className="font-medium text-attention">{s.peakTimes!.toFixed(1)}× monthly average</span> : "In your uploaded statements"} />
        <Stat k="Interest and fees" v={s.cards ? inr(s.fees) : "–"} vCls={s.cards ? (s.fees > 0 ? "text-attention" : "text-positive") : undefined}
          sub={s.cards ? (s.fees > 0 ? "Charged on uploaded statements" : "None on uploaded statements") : "No statements yet"} />
      </dl>
    </>
  );
}

function Stat({ k, v, sub, vCls }: { k: string; v: string; sub: React.ReactNode; vCls?: string }) {
  return <div className="min-w-0"><dt className="text-[12px] font-medium text-secondary">{k}</dt><dd className={cn("num mt-0.5 text-[20px] font-medium leading-tight", vCls)}>{v}</dd><dd className="mt-0.5 text-[11px] text-secondary">{sub}</dd></div>;
}
