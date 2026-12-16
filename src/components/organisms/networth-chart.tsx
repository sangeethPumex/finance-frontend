"use client";

import { useEffect, useRef, useState } from "react";
import { Info } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";
import { type NWPoint, type NWRange, useNetWorth } from "@/lib/api";
import { inr } from "@/lib/money";
import { smooth } from "@/components/molecules/charts";
import { Tabs } from "@/components/molecules/tabs";

type View = "networth" | "assets" | "cash";
const VIEWS: { value: View; label: string }[] = [{ value: "networth", label: "Net worth" }, { value: "assets", label: "Net worth vs owed" }, { value: "cash", label: "Cash" }];
const RANGES = (["1m", "3m", "6m", "1y"] as NWRange[]).map((r) => ({ value: r, label: r.toUpperCase() }));
// Net worth black, owed red, cash green, projection purple, today's marker yellow. UP and DOWN colour a change.
const INK = "#1c1c1b", RED = "#c62828", GREEN = "#1f8a5b", YELLOW = "#d9a406", PURPLE = "#8754CC", UP = "#397653", DOWN = "#A64C4C", GRID = "#EAEAE7";
const SERIES: Record<View, { label: string; get: (p: NWPoint) => number | undefined; color: string }[]> = {
  networth: [{ label: "Net worth", get: (p) => p.netWorthPaise, color: INK }],
  assets: [{ label: "Net worth", get: (p) => p.netWorthPaise, color: INK }, { label: "Owed", get: (p) => p.owedPaise, color: RED }],
  cash: [{ label: "Cash", get: (p) => p.cashPaise, color: GREEN }],
};
const PAD = { l: 56, r: 64, t: 16, b: 24 };
const day = (d: string) => new Date(`${d}T00:00:00Z`).getTime();
const fmt = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" });
const long = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
// 1 lakh = 1e5 rupees = 1e7 paise; 1 crore = 1e9 paise.
const lakh = (paise: number) => Math.abs(paise) >= 1e9 ? `₹${(paise / 1e9).toFixed(2)}Cr` : `₹${(paise / 1e7).toFixed(2)}L`;
const rupees = (paise: number) => inr(Math.round(paise / 100) * 100);
const sign = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "");
const tone = (n: number) => ({ color: n > 0 ? UP : n < 0 ? DOWN : undefined });

/** Wealth over time: recorded history, solid; one 90-day projection scenario, dashed. Today's figure lives in the KPI card. */
export function NetWorthChart() {
  const [range, setRange] = useState<NWRange>("6m"), [view, setView] = useState<View>("networth"), [scn, setScn] = useState(0), [hover, setHover] = useState<number>();
  const q = useNetWorth(range);
  // Draw at the real width so labels stay 11px on a phone instead of shrinking with the picture.
  const box = useRef<HTMLDivElement>(null), [W, setW] = useState(800);
  const H = W < 520 ? 240 : 280;
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width) || 800));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [q.data]);
  const d = q.data;
  if (!d || !d.history.length) return <p className="text-[13px] text-muted">{q.error ? q.error.message : d ? "No net-worth history recorded yet." : "Loading…"}</p>;

  const hist = d.history, proj = d.scenarios[scn]?.points ?? [];
  const all = [...hist, ...proj], cur = hist[hist.length - 1];
  const series = SERIES[view];
  const xs = all.map((p) => day(p.date)), x0 = Math.min(...xs), x1 = Math.max(...xs);
  const vals = all.flatMap((p) => series.map((s) => s.get(p))).filter((v): v is number => v !== undefined);
  const lo0 = Math.min(...vals), hi0 = Math.max(...vals), padV = (hi0 - lo0) * 0.15 || Math.abs(hi0) * 0.1 || 1, lo = lo0 - padV, hi = hi0 + padV;
  const x = (t: number) => PAD.l + (x1 === x0 ? 0 : ((t - x0) / (x1 - x0)) * (W - PAD.l - PAD.r));
  const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
  // A hand-entered month has no cash or owed figure, so those lines skip it rather than draw a zero.
  const path = (pts: NWPoint[], get: (p: NWPoint) => number | undefined) =>
    smooth(pts.flatMap((p) => { const v = get(p); return v === undefined ? [] : [[x(day(p.date)), y(v)]]; }));
  const shown = hover === undefined ? cur : all[hover];
  const projected = hover !== undefined && hover >= hist.length;
  const end = (get: (p: NWPoint) => number | undefined) => { const p = proj[proj.length - 1]; return p && get(p) !== undefined ? { x: x(day(p.date)), y: y(get(p)!), v: get(p)! } : undefined; };
  const tx = x(day(cur.date));
  const ticks = [0, 1, 2, 3].map((i) => lo + ((hi - lo) * (i + 0.5)) / 4);
  const horizon = proj[proj.length - 1]?.date;
  const last = (i: number) => d.scenarios[i].points[d.scenarios[i].points.length - 1].netWorthPaise;
  const order = d.scenarios.map((_, i) => i).sort((a, b) => last(a) - last(b)); // conservative to optimistic
  const metrics = [
    { label: "Net worth", v: shown.netWorthPaise },
    { label: "Cash", v: shown.cashPaise },
    { label: "Investments", v: shown.investmentsPaise },
    { label: "Outstanding debt", v: shown.owedPaise },
  ];

  return (
    <section className="bg-surface p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-[18px] font-semibold tracking-tight text-ink">Wealth trajectory</h3>
          <p className="mt-1 text-[13px] text-muted">Historical performance and projected growth</p>
        </div>
        <Tabs value={view} onChange={setView} items={VIEWS} />
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-5 text-[13px] text-muted">
          <span className="flex items-center gap-2"><svg width="20" height="2" aria-hidden><line x1="0" y1="1" x2="20" y2="1" stroke={series[0].color} strokeWidth="2" /></svg>Actual</span>
          <span className="flex items-center gap-2"><svg width="20" height="2" aria-hidden><line x1="0" y1="1" x2="20" y2="1" stroke={PURPLE} strokeWidth="2" strokeDasharray="3 3" /></svg>Projected · next 90 days</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[12px] text-muted">History</span>
          <Tabs value={range} onChange={setRange} items={RANGES} className="border-0!" />
        </div>
      </div>

      <div ref={box} className="relative mt-4">
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block touch-pan-y" role="img" aria-label="Net worth over time, with a dashed projection"
          onPointerLeave={() => setHover(undefined)}
          onPointerMove={(e) => {
            const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
            setHover(all.reduce((b, p, i) => (Math.abs(x(day(p.date)) - px) < Math.abs(x(day(all[b].date)) - px) ? i : b), 0));
          }}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke={GRID} />
              <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" className="fill-muted text-[11px] tabular-nums">{lakh(v)}</text>
            </g>
          ))}
          {proj.length > 0 && <line x1={tx} x2={tx} y1={PAD.t} y2={H - PAD.b} stroke={INK} strokeOpacity={0.12} />}
          {series.map((s) => {
            const e = end(s.get);
            return (
              <g key={s.label} fill="none" strokeWidth={2}>
                <path d={path(hist, s.get)} stroke={s.color} strokeLinecap="round" strokeLinejoin="round" />
                <path d={path([cur, ...proj], s.get)} stroke={PURPLE} strokeWidth={1.75} strokeDasharray="4 4" strokeLinecap="round" />
                {s.get(cur) !== undefined && <circle cx={tx} cy={y(s.get(cur)!)} r={4} stroke="none" fill={YELLOW} />}
                {e && <text x={e.x + 8} y={e.y + 4} stroke="none" fill={PURPLE} className="text-[11px] font-medium">{lakh(e.v)}</text>}
              </g>
            );
          })}
          {hover !== undefined && <line x1={x(day(all[hover].date))} x2={x(day(all[hover].date))} y1={PAD.t - 8} y2={H - PAD.b} stroke={INK} strokeOpacity={0.25} strokeDasharray="3 3" />}
          {hover !== undefined && series.map((s) => s.get(all[hover]) !== undefined && <circle key={s.label} cx={x(day(all[hover].date))} cy={y(s.get(all[hover])!)} r={5} fill="none" strokeWidth={1.5} stroke={projected ? PURPLE : s.color} />)}
          <text x={PAD.l} y={H - 4} className="fill-muted text-[11px]">{fmt(hist[0].date)}</text>
          <text x={tx} y={H - 4} textAnchor="middle" className="fill-muted text-[11px]">today</text>
          <text x={W - PAD.r} y={H - 4} textAnchor="end" className="fill-muted text-[11px]">{fmt(all[all.length - 1].date)}</text>
        </svg>
        {hover !== undefined && (() => {
          const hx = x(day(all[hover].date)), left = hx > W / 2;
          return (
            <div role="status" className="pointer-events-none absolute top-2 rounded-lg border border-white/60 bg-white/60 px-3 py-2 text-[12px] shadow-[0_4px_16px_rgba(0,0,0,.08)] backdrop-blur-md"
              style={left ? { right: W - hx + 10 } : { left: hx + 10 }}>
              <div className="mb-1 text-[11px] text-muted">{fmt(all[hover].date)}{projected && " · projected"}</div>
              {series.map((s) => { const v = s.get(all[hover]); return v !== undefined && (
                <div key={s.label} className="flex items-center gap-1.5 whitespace-nowrap"><span className="size-2 rounded-full" style={{ background: projected ? PURPLE : s.color }} /><span className="text-sub">{s.label}</span><span className="ml-auto pl-3 font-semibold text-ink tabular-nums">{inr(v)}</span></div>
              ); })}
            </div>
          );
        })()}
      </div>

      {/* The position at the hovered point, back to the latest snapshot when the pointer leaves. */}
      <div className="mt-6">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-[14px] font-semibold text-ink">{long(shown.date)}{projected && <span className="font-normal text-muted"> · projected</span>}</span>
          {hover !== 0 && <span className="text-[13px] tabular-nums" style={tone(shown.changePaise)}>{sign(shown.changePaise)}{rupees(Math.abs(shown.changePaise))} vs previous snapshot</span>}
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          {metrics.map((m) => (
            <div key={m.label}>
              <dt className="text-[12px] text-muted">{m.label}</dt>
              <dd className="mt-1.5 text-[18px] font-medium text-ink tabular-nums">{m.v === undefined ? "—" : rupees(m.v)}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="mt-8 border-t border-[#EAEAE7] pt-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h4 className="text-[14px] font-semibold text-ink">90-day outlook</h4>
            {horizon && <p className="mt-1 text-[13px] text-muted">Projected position on {long(horizon)}</p>}
          </div>
          <details className="relative">
            <summary className="flex cursor-pointer list-none items-center gap-1 text-[13px] text-muted hover:text-sub"><Info size={14} />Assumptions</summary>
            <div className="absolute right-0 z-10 mt-2 w-72 max-w-[80vw] border border-line bg-surface p-3 text-[12px] leading-relaxed text-sub shadow-[0_4px_16px_rgba(0,0,0,.08)]">
              {d.scenarios.map((s) => <p key={s.name} className="mb-2"><span className="font-medium text-ink">{s.name}:</span> {s.assumptions}.</p>)}
              <p className="text-muted">{d.method}</p>
            </div>
          </details>
        </div>
        <div className="mt-5 grid gap-6 sm:grid-cols-3">
          {order.map((i) => {
            const s = d.scenarios[i], v = last(i), pct = cur.netWorthPaise ? ((v - cur.netWorthPaise) / Math.abs(cur.netWorthPaise)) * 100 : 0;
            return (
              <button key={s.name} type="button" onClick={() => setScn(i)} aria-pressed={i === scn}
                className={cn("border-l-2 pl-3 text-left transition-colors", i === scn ? "border-[#8754CC]" : "border-transparent hover:border-line")}>
                <div className={cn("text-[13px]", i === scn ? "font-medium text-ink" : "text-muted")}>{s.name}</div>
                <div className="mt-1.5 text-[24px] font-medium text-ink tabular-nums">{lakh(v)}</div>
                <div className="mt-0.5 text-[13px] tabular-nums" style={tone(pct)}>{sign(pct)}{Math.abs(pct).toFixed(1)}% from today</div>
              </button>
            );
          })}
        </div>
        <p className="mt-5 text-[13px] text-muted">Rule-based projections from your income, spending and commitments, not guaranteed outcomes.</p>
      </div>
    </section>
  );
}
