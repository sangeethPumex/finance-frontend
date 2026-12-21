"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChartLineUp, Percent, Receipt, TrendUp } from "@phosphor-icons/react";
import { StatCard } from "@/components/molecules";
import { Tabs } from "@/components/molecules/tabs";
import type { BillPoint, Card } from "@/lib/api";
import { inr } from "@/lib/money";

type Metric = "bill" | "spend";
const COLORS = ["#1c1c1b", "#1f8a5b", "#c98a12", "#3b6fb6", "#a64c4c", "#7a5ea8"];
const GRID = "#EAEAE7", PAD = { l: 56, r: 16, t: 16, b: 28 };
const short = (p: number) => { const a = Math.abs(p); return a >= 1e7 ? `₹${(p / 1e7).toFixed(1)}L` : `₹${(p / 1e5).toFixed(0)}K`; };
const label = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
const next = (m: string) => { const [y, mo] = m.split("-").map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`; };

/** Each card's bill (or spend) by statement month, one line per card that has statements, with the spending numbers above it. */
export function CardBillsChart({ bills, cards }: { bills: BillPoint[]; cards: Card[] }) {
  const [metric, setMetric] = useState<Metric>("bill"), [hover, setHover] = useState<number>();
  const box = useRef<HTMLDivElement>(null), [W, setW] = useState(800);
  const H = W < 520 ? 220 : 280;
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width) || 800));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const d = useMemo(() => {
    if (bills.length === 0) return null;
    const names = new Map(cards.map((c) => [c.id, c.name]));
    const months: string[] = [];
    for (let m = bills[0].date.slice(0, 7); m <= bills[bills.length - 1].date.slice(0, 7); m = next(m)) months.push(m); // every month, so a gap shows as a gap
    const by = new Map<string, Map<string, BillPoint>>(); // card -> month -> bill
    for (const b of bills) (by.get(b.card_id) ?? by.set(b.card_id, new Map()).get(b.card_id)!).set(b.date.slice(0, 7), b);
    const lines = [...by].map(([id, byMonth], i) => ({ id, name: names.get(id) ?? "Card", color: COLORS[i % COLORS.length], byMonth }));
    const totals = months.map((m) => {
      const here = bills.filter((b) => b.date.startsWith(m));
      return { m, spend: here.reduce((t, b) => t + b.spends_paise, 0), fees: here.reduce((t, b) => t + b.charges_paise, 0), n: here.length };
    });
    return { months, lines, totals };
  }, [bills, cards]);

  if (!d) return null;
  const val = (b?: BillPoint) => (b ? (metric === "bill" ? b.total_due_paise : b.spends_paise) : undefined);
  const all = d.lines.flatMap((l) => d.months.map((m) => val(l.byMonth.get(m))).filter((v): v is number => v !== undefined));
  const lo = Math.min(0, ...all), hi = Math.max(...all, 1), top = hi + (hi - lo) * 0.1;
  const x = (i: number) => PAD.l + (d.months.length === 1 ? (W - PAD.l - PAD.r) / 2 : (i / (d.months.length - 1)) * (W - PAD.l - PAD.r));
  const y = (v: number) => PAD.t + (1 - (v - lo) / (top - lo)) * (H - PAD.t - PAD.b);
  const ticks = [0, 1, 2, 3].map((i) => lo + ((top - lo) * i) / 3);
  const every = Math.ceil(d.months.length / Math.max(Math.floor((W - PAD.l) / 56), 1)); // keep month labels from overlapping

  const have = d.totals.filter((t) => t.n > 0), last = have[have.length - 1], prevT = d.totals[d.totals.indexOf(last) - 1];
  const avg = have.reduce((t, m) => t + m.spend, 0) / have.length, peak = have.reduce((b, m) => (m.spend > b.spend ? m : b));
  const fees = have.reduce((t, m) => t + m.fees, 0);
  const change = prevT && prevT.n > 0 && prevT.spend > 0 ? ((last.spend - prevT.spend) / prevT.spend) * 100 : undefined;

  return (
    <section className="mt-6">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label={`Spent in ${label(last.m)}`} icon={Receipt} value={inr(last.spend)}
          sub={`${change === undefined ? "" : `${change >= 0 ? "Up" : "Down"} ${Math.abs(Math.round(change))}% on the month before · `}${last.n} of ${d.lines.length} cards`} />
        <StatCard label="Monthly average" icon={ChartLineUp} value={inr(Math.round(avg))} sub={`Over ${have.length} month${have.length === 1 ? "" : "s"} of statements`} />
        <StatCard label="Highest month" icon={TrendUp} value={inr(peak.spend)} tone={peak.spend > avg * 1.3 ? "warn" : "neutral"} sub={label(peak.m)} />
        <StatCard label="Interest and fees" icon={Percent} value={inr(fees)} tone={fees > 0 ? "bad" : "good"} sub={fees > 0 ? "Paid on these statements: pay in full to avoid it" : "None charged on these statements"} />
      </div>

      <div className="mt-4 border border-line bg-surface p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[13px] font-semibold">{metric === "bill" ? "Bill by month" : "Spending by month"}</h2>
          <Tabs value={metric} onChange={setMetric} items={[{ value: "bill", label: "Bill" }, { value: "spend", label: "Spends" }]} className="border-0!" />
        </div>
        <div ref={box} className="relative mt-2">
          <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block touch-pan-y" role="img" aria-label="Credit card bills by month"
            onPointerLeave={() => setHover(undefined)}
            onPointerMove={(e) => {
              const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
              setHover(d.months.reduce((b, _, k) => (Math.abs(x(k) - px) < Math.abs(x(b) - px) ? k : b), 0));
            }}>
            {ticks.map((v) => (
              <g key={v}>
                <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke={GRID} />
                <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" className="fill-muted text-[11px] tabular-nums">{short(v)}</text>
              </g>
            ))}
            {d.months.map((m, i) => i % every === 0 && <text key={m} x={x(i)} y={H - 8} textAnchor="middle" className="fill-muted text-[11px]">{label(m)}</text>)}
            {hover !== undefined && <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={H - PAD.b} stroke="#1c1c1b" strokeOpacity={0.25} strokeDasharray="3 3" />}
            {d.lines.map((l) => {
              const pts = d.months.map((m, i) => ({ i, v: val(l.byMonth.get(m)) }));
              const path = pts.reduce((s, p, k) => (p.v === undefined ? s : `${s}${pts[k - 1]?.v === undefined ? "M" : "L"}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`), "");
              return (
                <g key={l.id}>
                  <path d={path} fill="none" stroke={l.color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                  {pts.map((p) => p.v !== undefined && <circle key={p.i} cx={x(p.i)} cy={y(p.v)} r={hover === p.i ? 5 : 3} fill={l.color} />)}
                </g>
              );
            })}
          </svg>
          {hover !== undefined && (
            <div role="status" className="pointer-events-none absolute top-2 rounded-lg border border-white/60 bg-white/70 px-3 py-2 text-[12px] shadow-[0_4px_16px_rgba(0,0,0,.08)] backdrop-blur-md"
              style={x(hover) > W / 2 ? { right: W - x(hover) + 10 } : { left: x(hover) + 10 }}>
              <div className="mb-1 text-[11px] text-muted">{label(d.months[hover])}</div>
              {d.lines.map((l) => { const v = val(l.byMonth.get(d.months[hover])); return v === undefined ? null : (
                <div key={l.id} className="flex items-center gap-2 whitespace-nowrap"><span className="size-2 shrink-0 rounded-full" style={{ background: l.color }} /><span className="text-sub">{l.name}</span><span className="num ml-auto pl-3 font-semibold text-ink">{inr(v)}</span></div>
              ); })}
            </div>
          )}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[12px]">
          {d.lines.map((l) => <li key={l.id} className="flex items-center gap-2"><span className="h-0.5 w-4" style={{ background: l.color }} /><span className="text-sub">{l.name}</span></li>)}
        </ul>
        <p className="mt-2 text-[12px] text-muted">Each point is a statement you uploaded, placed in the month it was generated. Upload earlier statements to extend the lines.</p>
      </div>
    </section>
  );
}
