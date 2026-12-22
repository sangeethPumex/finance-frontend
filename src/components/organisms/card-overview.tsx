import { ArrowDown, ArrowUp, CheckCircle, Info, Warning, WarningOctagon } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";
import { BAND_LABEL, summary, type Exposure, type Spend } from "@/lib/card-insights";
import { shortDate } from "@/lib/dates";
import { inr } from "@/lib/money";

const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });
const TONE = { positive: "text-positive", attention: "text-attention", critical: "text-critical", muted: "text-secondary" } as const;
const ICON = { positive: CheckCircle, attention: Warning, critical: WarningOctagon, muted: Info } as const;

/** What the numbers mean, in a sentence. Chips carry an icon and a label so meaning never rests on colour alone. */
export function CardSummary({ x, s }: { x: Exposure; s: Spend }) {
  const sum = summary(x, s);
  if (!sum) return null;
  return (
    <section aria-label="Summary" className="mb-6 border border-line bg-surface px-4 py-4 sm:px-6">
      <div className="flex flex-wrap gap-x-5 gap-y-1.5">
        {sum.chips.map((c) => { const I = ICON[c.tone]; return <span key={c.label} className={cn("flex items-center gap-1.5 text-[13px] font-medium", TONE[c.tone])}><I size={15} weight="bold" aria-hidden />{c.label}</span>; })}
      </div>
      <p className="mt-2 max-w-[760px] text-[14px] leading-relaxed text-sub">{sum.text}</p>
    </section>
  );
}

function Primary({ label, value, children, foot }: { label: string; value: string; children?: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col border border-line bg-surface p-4 sm:p-5">
      <div className="text-[13px] font-medium text-muted">{label}</div>
      <div className="num mt-2 text-[32px] font-semibold leading-none tracking-tight sm:text-[36px]">{value}</div>
      {children}
      {foot && <div className="mt-auto border-t border-line-soft pt-3 text-[13px]">{foot}</div>}
    </div>
  );
}

const fillBy = { low: "bg-positive", moderate: "bg-attention", high: "bg-critical" } as const;

/** Three questions, three cards: how much credit am I using, what do I owe and when, how am I spending against usual. */
export function CardKpis({ x, s, loading }: { x: Exposure; s: Spend; loading?: boolean }) {
  if (loading) return <div className="grid gap-4 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-[196px] animate-pulse border border-line bg-tint" />)}</div>;
  const next = x.dues[0];
  const { last } = s;
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-3">
        <Primary label="Credit utilisation" value={x.util === undefined ? "–" : `${(x.util * 100).toFixed(1)}%`}
          foot={x.util === undefined ? <span className="text-muted">Add limits to your cards to see this.</span> : <span className="num text-muted">{inr(x.used)} outstanding of {inr(x.limit)} total limit</span>}>
          {x.band && x.util !== undefined && (
            <>
              <div className="mt-3 h-1 w-full bg-tint" role="progressbar" aria-label="Credit utilisation" aria-valuenow={Math.round(x.util * 100)} aria-valuemin={0} aria-valuemax={100}><div className={cn("h-full", fillBy[x.band])} style={{ width: `${Math.min(x.util, 1) * 100}%` }} /></div>
              <div className={cn("mt-2 mb-4 text-[13px] font-medium", x.band === "low" ? "text-positive" : x.band === "moderate" ? "text-attention" : "text-critical")}>{BAND_LABEL[x.band]}</div>
            </>
          )}
        </Primary>

        <Primary label="Outstanding bills" value={inr(x.owing)}
          foot={next ? (
            <div className="flex items-baseline justify-between gap-3"><span className="min-w-0 truncate text-muted">Next · {shortDate(next.st.due_date)} · {next.card.name}</span><span className="num shrink-0 text-[15px] font-semibold">{inr(next.st.unpaid_paise)}</span></div>
          ) : <span className="text-muted">{x.missing.length > 0 ? "Nothing known to be due. Some statements are missing." : "No statement is waiting to be paid."}</span>}>
          <div className="mt-3 mb-4 text-[13px] text-muted">{x.dues.length === 0 ? "No upcoming payments" : `${x.dues.length} upcoming payment${x.dues.length === 1 ? "" : "s"}`}</div>
        </Primary>

        <Primary label={last ? `${monthLabel(last.m)} spending` : "Spending"} value={last ? inr(last.spend) : "–"}
          foot={last ? <span className="num text-muted">Monthly average {inr(Math.round(s.avg))}{s.partial && " · partial statement coverage"}</span> : <span className="text-muted">Upload statements to see spending.</span>}>
          {last && (
            <div className="mt-3 mb-4 flex items-center gap-1.5 text-[13px] font-medium text-sub">
              {s.vsAvg === undefined ? <span className="text-muted">Not enough months to compare</span> : <>
                {s.vsAvg <= 0 ? <ArrowDown size={14} weight="bold" aria-hidden /> : <ArrowUp size={14} weight="bold" aria-hidden />}
                <span className="num">{Math.abs(s.vsAvg).toFixed(1)}% {s.vsAvg <= 0 ? "below" : "above"} monthly average</span></>}
            </div>
          )}
        </Primary>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 border border-line bg-tint/50 px-4 py-3 sm:px-5 lg:grid-cols-4">
        {([
          ["Available credit", x.limit > 0 ? inr(x.available) : "–", "Borrowing capacity, not savings"],
          ["Total credit limit", x.limit > 0 ? inr(x.limit) : "–", `${x.creditCards} card${x.creditCards === 1 ? "" : "s"}`],
          [s.peak ? `Peak spending · ${new Date(`${s.peak.m}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" })}` : "Peak spending", s.peak ? inr(s.peak.spend) : "–", s.peakTimes && s.peakTimes >= 1.5 ? `${s.peakTimes.toFixed(1)}× monthly average` : "In your uploaded statements"],
          ["Interest and fees", s.cards ? inr(s.fees) : "–", s.cards ? (s.fees > 0 ? "Charged on uploaded statements" : "None on uploaded statements") : "No statements yet"],
        ] as const).map(([k, v, sub]) => (
          <div key={k} className="min-w-0"><dt className="text-[12px] font-medium text-muted">{k}</dt><dd className="num mt-0.5 text-[20px] font-medium leading-tight">{v}</dd><dd className="text-[12px] text-muted">{sub}</dd></div>
        ))}
      </dl>
    </>
  );
}
