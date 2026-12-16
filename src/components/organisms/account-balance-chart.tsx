"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { inr } from "@/lib/money";
import { smooth } from "@/components/molecules/charts";
import { Tabs } from "@/components/molecules/tabs";

type Range = "1m" | "3m" | "6m" | "all";
const RANGES: { value: Range; label: string; days: number }[] = [{ value: "1m", label: "1M", days: 30 }, { value: "3m", label: "3M", days: 90 }, { value: "6m", label: "6M", days: 180 }, { value: "all", label: "ALL", days: 1e9 }];
const INK = "#1c1c1b", YELLOW = "#d9a406", UP = "#397653", DOWN = "#A64C4C", GRID = "#EAEAE7";
const PAD = { l: 56, r: 16, t: 16, b: 24 };
const day = (d: string) => new Date(`${d}T00:00:00Z`).getTime();
const fmt = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" });
const long = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
// paise -> a short axis label: 1 lakh = 1e7 paise, 1 crore = 1e9, 1 thousand = 1e5.
const short = (p: number) => { const a = Math.abs(p); return a >= 1e9 ? `₹${(p / 1e9).toFixed(2)}Cr` : a >= 1e7 ? `₹${(p / 1e7).toFixed(2)}L` : `₹${(p / 1e5).toFixed(1)}K`; };
const sign = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "");
const tone = (n: number) => ({ color: n > 0 ? UP : n < 0 ? DOWN : undefined });

/** An account's end-of-day balance over time, in the net-worth chart's style: range tabs, hover for any day, today marked. */
export function AccountBalanceChart({ series }: { series: { date: string; paise: number }[] }) {
  const [range, setRange] = useState<Range>("3m"), [hover, setHover] = useState<number>();
  const box = useRef<HTMLDivElement>(null), [W, setW] = useState(800);
  const H = W < 520 ? 220 : 260;
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width) || 800));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const days = RANGES.find((r) => r.value === range)!.days;
  const pts = useMemo(() => series.slice(-days), [series, days]);
  if (pts.length === 0) return <p className="text-[13px] text-muted">No balance history yet.</p>;

  const cur = pts[pts.length - 1], vals = pts.map((p) => p.paise);
  const lo0 = Math.min(...vals), hi0 = Math.max(...vals), padV = (hi0 - lo0) * 0.15 || Math.abs(hi0) * 0.1 || 1, lo = lo0 - padV, hi = hi0 + padV;
  const x0 = day(pts[0].date), x1 = day(cur.date);
  const x = (t: number) => PAD.l + (x1 === x0 ? 0 : ((t - x0) / (x1 - x0)) * (W - PAD.l - PAD.r));
  const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
  const ticks = [0, 1, 2, 3].map((i) => lo + ((hi - lo) * (i + 0.5)) / 4);
  const i = hover ?? pts.length - 1, shown = pts[i], prev = pts[i - 1];
  const change = prev ? shown.paise - prev.paise : 0;
  const line = smooth(pts.map((p) => [x(day(p.date)), y(p.paise)]));

  return (
    <div>
      <div className="flex justify-end"><Tabs value={range} onChange={setRange} items={RANGES.map(({ value, label }) => ({ value, label }))} className="border-0!" /></div>
      <div ref={box} className="relative mt-2">
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block touch-pan-y" role="img" aria-label="Account balance over time"
          onPointerLeave={() => setHover(undefined)}
          onPointerMove={(e) => {
            const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
            setHover(pts.reduce((b, p, k) => (Math.abs(x(day(p.date)) - px) < Math.abs(x(day(pts[b].date)) - px) ? k : b), 0));
          }}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke={GRID} />
              <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" className="fill-muted text-[11px] tabular-nums">{short(v)}</text>
            </g>
          ))}
          <path d={line} fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={x(x1)} cy={y(cur.paise)} r={4} fill={YELLOW} />
          {hover !== undefined && <line x1={x(day(shown.date))} x2={x(day(shown.date))} y1={PAD.t - 8} y2={H - PAD.b} stroke={INK} strokeOpacity={0.25} strokeDasharray="3 3" />}
          {hover !== undefined && <circle cx={x(day(shown.date))} cy={y(shown.paise)} r={5} fill="none" strokeWidth={1.5} stroke={INK} />}
          <text x={PAD.l} y={H - 4} className="fill-muted text-[11px]">{fmt(pts[0].date)}</text>
          <text x={W - PAD.r} y={H - 4} textAnchor="end" className="fill-muted text-[11px]">today</text>
        </svg>
        {hover !== undefined && (() => {
          const hx = x(day(shown.date)), left = hx > W / 2;
          return (
            <div role="status" className="pointer-events-none absolute top-2 rounded-lg border border-white/60 bg-white/60 px-3 py-2 text-[12px] shadow-[0_4px_16px_rgba(0,0,0,.08)] backdrop-blur-md" style={left ? { right: W - hx + 10 } : { left: hx + 10 }}>
              <div className="mb-1 text-[11px] text-muted">{fmt(shown.date)}</div>
              <div className="whitespace-nowrap font-semibold text-ink tabular-nums">{inr(shown.paise)}</div>
            </div>
          );
        })()}
      </div>
      <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-[14px] font-semibold text-ink">{long(shown.date)}</span>
        {prev && <span className="text-[13px] tabular-nums" style={tone(change)}>{sign(change)}{inr(Math.abs(change))} vs previous day</span>}
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-x-6 text-[13px]">
        {([["Balance", shown.paise], ["Low", lo0], ["High", hi0]] as const).map(([k, v]) => (
          <div key={k}><dt className="text-[12px] text-muted">{k}</dt><dd className="mt-1 text-[16px] font-medium text-ink tabular-nums">{inr(v)}</dd></div>
        ))}
      </dl>
    </div>
  );
}
