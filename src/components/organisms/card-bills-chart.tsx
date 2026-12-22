"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Tabs } from "@/components/molecules/tabs";
import type { BillPoint, Card } from "@/lib/api";
import { TONE_TEXT, varianceTone, type Spend } from "@/lib/card-insights";
import { cn } from "@/lib/cn";
import { inr } from "@/lib/money";

type Metric = "bill" | "spend";
const COLORS = ["#1c1c1b", "#1f8a5b", "#c98a12", "#3b6fb6", "#a64c4c", "#7a5ea8"];
const GRID = "#EAEAE7", PAD = { l: 56, r: 16, t: 20, b: 28 };
/** Paise to a short axis label in Indian units: K (thousand), L (lakh, 1,00,000) and Cr (crore, 1,00,00,000) of rupees. */
export const short = (paise: number) => {
  const r = paise / 100, a = Math.abs(r), trim = (n: number) => n.toFixed(1).replace(/\.0$/, "");
  return a >= 1e7 ? `₹${trim(r / 1e7)}Cr` : a >= 1e5 ? `₹${trim(r / 1e5)}L` : a >= 1e3 ? `₹${trim(r / 1e3)}K` : `₹${Math.round(r)}`;
};
const label = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });
const pct = (a: number, b: number) => (b > 0 ? ((a - b) / b) * 100 : undefined);
const sign = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}%`;

/** Each card's bill (or spend) by statement month, with the numbers that explain it above. A month with no statement is shaded: unknown is not zero. */
export function CardBillsChart({ bills, cards, spend }: { bills: BillPoint[]; cards: Card[]; spend: Spend }) {
  const [metric, setMetric] = useState<Metric>("bill"), [hover, setHover] = useState<number>();
  const [only, setOnly] = useState<string>(), [showAvg, setShowAvg] = useState(true);
  const box = useRef<HTMLDivElement>(null), [W, setW] = useState(640);
  const H = W < 520 ? 220 : 270;
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width) || 640));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const d = useMemo(() => {
    if (bills.length === 0) return null;
    const names = new Map(cards.map((c) => [c.id, c.name]));
    const by = new Map<string, Map<string, BillPoint>>(); // card -> month -> bill
    for (const b of bills) (by.get(b.card_id) ?? by.set(b.card_id, new Map()).get(b.card_id)!).set(b.date.slice(0, 7), b);
    const lines = [...by].map(([id, byMonth], i) => ({ id, name: names.get(id) ?? "Card", color: COLORS[i % COLORS.length], byMonth }));
    return { lines, months: spend.months.map((m) => m.m) };
  }, [bills, cards, spend.months]);

  if (!d || !spend.last || !spend.peak) return null;
  const vis = d.lines.filter((l) => !only || l.id === only);
  const val = (b?: BillPoint) => (b ? (metric === "bill" ? b.total_due_paise : b.spends_paise) : undefined);
  const prevOf = (l: (typeof d.lines)[number], i: number) => (i > 0 ? val(l.byMonth.get(d.months[i - 1])) : undefined);
  const all = vis.flatMap((l) => d.months.map((m) => val(l.byMonth.get(m))).filter((v): v is number => v !== undefined));
  const mean = all.length ? all.reduce((t, v) => t + v, 0) / all.length : undefined; // the average of what is plotted, so the line is true to the scale of the points
  const lo = Math.min(0, ...all), hi = Math.max(...all, 1), top = hi + (hi - lo) * 0.12;
  const x = (i: number) => PAD.l + (d.months.length === 1 ? (W - PAD.l - PAD.r) / 2 : (i / (d.months.length - 1)) * (W - PAD.l - PAD.r));
  const y = (v: number) => PAD.t + (1 - (v - lo) / (top - lo)) * (H - PAD.t - PAD.b);
  const ticks = [0, 1, 2, 3].map((i) => lo + ((top - lo) * i) / 3);
  const every = Math.ceil(d.months.length / Math.max(Math.floor((W - PAD.l) / 56), 1)); // keep month labels from overlapping
  const band = d.months.length === 1 ? 24 : (W - PAD.l - PAD.r) / (d.months.length - 1);

  const { last, peak, avg } = spend, vsAvg = pct(last.spend, avg);
  // the peak point of whichever line is highest, so the annotation sits on a real point
  let peakPt: { i: number; v: number; color: string } | undefined;
  for (const l of vis) d.months.forEach((m, i) => { const v = val(l.byMonth.get(m)); if (v !== undefined && (!peakPt || v > peakPt.v)) peakPt = { i, v, color: l.color }; });
  // the annotation compares like with like: this metric's peak against this metric's own average (bills against bills, spends against spends)
  const peakX = peakPt && mean ? peakPt.v / mean : undefined;
  const spiky = peakPt && peakX !== undefined && peakX >= 1.5 && spend.months.filter((m) => m.n > 0).length > 2;
  const devTone = varianceTone(vsAvg, spend.partial);

  return (
    <section className="border border-line bg-surface">
      <div className="border-b border-line px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-[18px] font-semibold">Credit card activity</h2><span className="text-[13px] text-muted">{spend.months.length} month{spend.months.length === 1 ? "" : "s"} of statements</span></div>
        <dl className="mt-3 grid grid-cols-3 gap-4">
          <div><dt className="text-[12px] font-medium text-secondary">Monthly average</dt><dd className="num mt-0.5 text-[22px] font-medium leading-tight">{inr(Math.round(avg))}</dd></div>
          <div><dt className="text-[12px] font-medium text-secondary">{monthName(last.m)}{spend.partial ? " so far" : ""}</dt><dd className="num mt-0.5 text-[22px] font-medium leading-tight">{inr(last.spend)}</dd></div>
          <div><dt className="text-[12px] font-medium text-secondary">Compared to average</dt><dd className={cn("num mt-0.5 text-[22px] font-semibold leading-tight", TONE_TEXT[devTone])}>{vsAvg === undefined || spend.months.filter((m) => m.n > 0).length < 2 ? "–" : sign(vsAvg)}{spend.partial && vsAvg !== undefined && <span className="ml-1.5 text-[12px] font-normal text-secondary">incomplete</span>}</dd></div>
        </dl>
        {spend.peakTimes && peak.m !== last.m && (
          <div className="mt-4 border-t border-line-soft pt-3">
            <div className="text-[12px] font-medium text-muted">Spending comparison</div>
            <div className="mt-2 flex flex-col gap-1.5" role="img" aria-label={`${monthName(peak.m)} ${inr(peak.spend)}, monthly average ${inr(Math.round(avg))}, ${monthName(last.m)} ${inr(last.spend)}`}>
              {([[monthName(peak.m), peak.spend, "bg-attention"], ["Monthly average", avg, "bg-strong"], [`${monthName(last.m)}${spend.partial ? " so far" : ""}`, last.spend, spend.partial ? "partial" : "bg-informational"]] as const).map(([k, v, c]) => (
                <div key={k} className="grid grid-cols-[110px_1fr_auto] items-center gap-3 text-[12px]">
                  <span className="truncate text-secondary">{k}</span>
                  <span className="h-1.5 bg-tint"><span className={cn("block h-full", c !== "partial" && c)} style={{ width: `${Math.max((v / peak.spend) * 100, 1)}%`, ...(c === "partial" && { background: "repeating-linear-gradient(45deg,var(--color-unverified) 0 3px,transparent 3px 6px)" }) }} /></span>
                  <span className="num font-medium">{inr(Math.round(v))}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-secondary">{monthName(peak.m)} spending was about <span className="font-semibold text-attention">{spend.peakTimes.toFixed(1)}× your monthly average</span>.{" "}
              {monthName(last.m)} is {last.spend < avg ? "lower" : "above average"} so far{spend.partial ? <>, <span className="font-medium text-attention">but statement coverage is incomplete</span></> : ""}.</p>
          </div>
        )}
      </div>

      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-[14px] font-medium">{metric === "bill" ? "Bill by month" : "Spending by month"}</h3>
          <div className="flex items-center gap-3">
            {metric === "spend" && <label className="flex cursor-pointer items-center gap-1.5 text-[12px] text-muted"><input type="checkbox" checked={showAvg} onChange={(e) => setShowAvg(e.target.checked)} className="accent-ink" />Average</label>}
            <Tabs value={metric} onChange={setMetric} items={[{ value: "bill", label: "Bill" }, { value: "spend", label: "Spends" }]} className="border-0!" />
          </div>
        </div>
        <div ref={box} className="relative mt-2">
          <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block touch-pan-y" role="img" aria-label="Credit card bills by month"
            onPointerLeave={() => setHover(undefined)}
            onPointerMove={(e) => {
              const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
              setHover(d.months.reduce((b, _, k) => (Math.abs(x(k) - px) < Math.abs(x(b) - px) ? k : b), 0));
            }}>
            <defs><pattern id="nostmt" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#d3d0ca" strokeWidth="1" /></pattern></defs>
            {spend.months.map((m, i) => m.n === 0 && <rect key={m.m} x={x(i) - band / 2} y={PAD.t} width={band} height={H - PAD.t - PAD.b} fill="url(#nostmt)" opacity={0.7}><title>No statement uploaded for {label(m.m)}</title></rect>)}
            {ticks.map((v) => (
              <g key={v}>
                <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke={GRID} />
                <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" className="fill-muted text-[11px] tabular-nums">{short(v)}</text>
              </g>
            ))}
            {metric === "spend" && showAvg && mean !== undefined && <g><line x1={PAD.l} x2={W - PAD.r} y1={y(mean)} y2={y(mean)} stroke="#787772" strokeDasharray="4 4" /><text x={W - PAD.r} y={y(mean) - 5} textAnchor="end" className="fill-secondary text-[10px]">average statement {short(mean)}</text></g>}
            {d.months.map((m, i) => i % every === 0 && <text key={m} x={x(i)} y={H - 8} textAnchor="middle" className="fill-muted text-[11px]">{label(m)}</text>)}
            {hover !== undefined && <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={H - PAD.b} stroke="#1c1c1b" strokeOpacity={0.25} strokeDasharray="3 3" />}
            {vis.map((l) => {
              const pts = d.months.map((m, i) => ({ i, v: val(l.byMonth.get(m)) }));
              const path = pts.reduce((s, p, k) => (p.v === undefined ? s : `${s}${pts[k - 1]?.v === undefined ? "M" : "L"}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`), "");
              return (
                <g key={l.id}>
                  <path d={path} fill="none" stroke={l.color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                  {pts.map((p) => p.v !== undefined && <circle key={p.i} cx={x(p.i)} cy={y(p.v)} r={hover === p.i ? 5 : 3} fill={l.color} />)}
                </g>
              );
            })}
            {spiky && peakPt && (
              <g aria-hidden>
                <circle cx={x(peakPt.i)} cy={y(peakPt.v)} r={7} fill="none" stroke={peakPt.color} strokeOpacity={0.5} />
                <text x={Math.min(Math.max(x(peakPt.i), PAD.l + 40), W - PAD.r - 40)} y={Math.max(y(peakPt.v) - 12, 10)} textAnchor="middle" className="fill-attention text-[11px] font-medium">{inr(peakPt.v)} · {peakX!.toFixed(1)}× avg</text>
              </g>
            )}
          </svg>
          {hover !== undefined && (
            <div role="status" className="pointer-events-none absolute top-2 rounded-lg border border-white/60 bg-white/80 px-3 py-2 text-[12px] shadow-[0_4px_16px_rgba(0,0,0,.08)] backdrop-blur-md"
              style={x(hover) > W / 2 ? { right: W - x(hover) + 10 } : { left: x(hover) + 10 }}>
              <div className="mb-1 text-[11px] text-muted">{label(d.months[hover])}</div>
              {spend.months[hover].n === 0 && <div className="text-muted">No statement uploaded</div>}
              {vis.map((l) => {
                const v = val(l.byMonth.get(d.months[hover])); if (v === undefined) return null;
                const p = prevOf(l, hover), ch = p === undefined ? undefined : pct(v, p);
                return (
                  <div key={l.id} className="flex items-center gap-2 whitespace-nowrap"><span className="size-2 shrink-0 rounded-full" style={{ background: l.color }} /><span className="text-sub">{l.name}</span>
                    <span className="num ml-auto pl-3 font-semibold text-ink">{inr(v)}</span>{ch !== undefined && <span className="num w-14 text-right text-muted">{sign(ch)}</span>}</div>
                );
              })}
            </div>
          )}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
          {d.lines.map((l) => (
            <li key={l.id}>
              <button type="button" aria-pressed={only === l.id} onClick={() => setOnly(only === l.id ? undefined : l.id)} className={cn("flex items-center gap-2 py-0.5 transition-opacity", only && only !== l.id && "opacity-40")}>
                <span className="h-0.5 w-4" style={{ background: l.color }} /><span className={cn("text-sub", only === l.id && "font-medium text-ink")}>{l.name}</span>
              </button>
            </li>
          ))}
          {spend.months.some((m) => m.n === 0) && <li className="flex items-center gap-2 py-0.5 text-muted"><span className="h-2.5 w-4 border border-line" style={{ background: "repeating-linear-gradient(45deg,#d3d0ca 0 1px,transparent 1px 5px)" }} />No statement</li>}
        </ul>
        <p className="mt-2 text-[11px] text-faint">Each point is a statement you uploaded, placed in the month it was generated. Select a card to isolate it.</p>
      </div>
    </section>
  );
}
