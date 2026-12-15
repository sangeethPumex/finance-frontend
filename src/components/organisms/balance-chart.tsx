"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { type DailySnapshot, useSnapshots } from "@/lib/api";
import { bankName } from "@/lib/banks";
import { inr } from "@/lib/money";
import { smooth } from "@/components/molecules/charts";

const RANGES = [{ v: "1M", days: 30 }, { v: "3M", days: 91 }, { v: "6M", days: 182 }, { v: "1Y", days: 365 }] as const;
const COLORS = ["#1c1c1b", "#1f8a5b", "#7c3aed", "#d9a406", "#c62828", "#2563eb", "#0e7490", "#be185d"];
const PAD = { l: 52, r: 12, t: 12, b: 22 };
const iso = (d: Date) => d.toLocaleDateString("en-CA");
const t = (d: string) => new Date(`${d}T00:00:00Z`).getTime();
const fmt = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" });
const short = (p: number) => { const r = Math.abs(p) / 100, s = p < 0 ? "-" : ""; return r >= 1e7 ? `${s}₹${(r / 1e7).toFixed(1)}Cr` : r >= 1e5 ? `${s}₹${(r / 1e5).toFixed(1)}L` : r >= 1e3 ? `${s}₹${(r / 1e3).toFixed(0)}k` : `${s}₹${Math.round(r)}`; };
const Pick = ({ on, children, ...p }: { on: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" {...p} className={cn("text-[12px] transition-colors", on ? "font-medium text-ink underline underline-offset-4" : "text-muted hover:text-sub")}>{children}</button>
);

/** Every account's closing balance per day (or per week) on one chart, from the daily snapshots, with what came in and went out over the range. */
export function BalanceChart() {
  const [range, setRange] = useState<(typeof RANGES)[number]>(RANGES[2]), [weekly, setWeekly] = useState(false), [off, setOff] = useState<string[]>([]), [hover, setHover] = useState<number>();
  const to = iso(new Date()), from = iso(new Date(Date.now() - range.days * 864e5));
  const q = useSnapshots(from, to);
  const box = useRef<HTMLDivElement>(null), [W, setW] = useState(800);
  const H = W < 520 ? 200 : 240;
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width) || 800));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [q.data]);

  const days = q.data ?? [];
  if (days.length < 2) return <div className="rounded-lg border border-line bg-surface px-4 py-5 text-[13px] text-muted sm:px-6">{q.error ? q.error.message : q.isLoading ? "Loading…" : "Balance history appears once there are two days of snapshots."}</div>;

  // Weekly keeps every 7th day counting back from the latest, so the last point is always today's balance.
  const rows: DailySnapshot[] = weekly ? days.filter((_, i) => (days.length - 1 - i) % 7 === 0) : days;
  const accounts = [...new Map(days.flatMap((d) => d.accounts).map((a) => [a.id, a])).values()];
  const series = [...accounts.map((a, i) => ({ id: a.id, label: `${a.name}${bankName(a.bank).toLowerCase() === a.name.trim().toLowerCase() ? "" : ` · ${bankName(a.bank)}`}`, color: COLORS[(i + 1) % COLORS.length], get: (d: DailySnapshot) => d.accounts.find((x) => x.id === a.id)?.paise })),
    { id: "total", label: "All accounts", color: COLORS[0], get: (d: DailySnapshot) => d.cashPaise }];
  const shown = series.filter((s) => !off.includes(s.id));
  const vals = rows.flatMap((d) => shown.map((s) => s.get(d))).filter((v): v is number => v !== undefined);
  const lo0 = Math.min(0, ...vals), hi0 = Math.max(0, ...vals), pad = (hi0 - lo0) * 0.08 || 1, lo = lo0 < 0 ? lo0 - pad : 0, hi = hi0 + pad;
  const x0 = t(rows[0].date), x1 = t(rows[rows.length - 1].date);
  const x = (d: string) => PAD.l + (x1 === x0 ? 0 : ((t(d) - x0) / (x1 - x0)) * (W - PAD.l - PAD.r));
  const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
  const line = (get: (d: DailySnapshot) => number | undefined) => smooth(rows.flatMap((d) => { const v = get(d); return v === undefined ? [] : [[x(d.date), y(v)]]; }));
  const ticks = [0, 1, 2, 3].map((i) => lo + ((hi - lo) * i) / 3);
  const cur = hover === undefined ? rows[rows.length - 1] : rows[hover];
  const first = days[0], last = days[days.length - 1];
  const income = days.reduce((n, d) => n + d.incomePaise, 0), spent = days.reduce((n, d) => n + d.spentPaise, 0);
  const lowest = days.reduce((m, d) => (d.cashPaise < m.cashPaise ? d : m), days[0]);
  const stat = "rounded-md border border-line-soft px-3 py-2";

  return (
    <div className="mb-6 rounded-lg border border-line bg-surface px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold tracking-tight">Balance by account</h3>
          <p className="mt-0.5 text-[12px] text-muted">Closing balance of each account, {weekly ? "one point a week" : "one point a day"}</p>
        </div>
        <div className="flex flex-col gap-1.5 sm:items-end">
          <div className="flex gap-4">{RANGES.map((r) => <Pick key={r.v} on={range.v === r.v} onClick={() => { setRange(r); setHover(undefined); }}>{r.v}</Pick>)}</div>
          <div className="flex gap-4"><Pick on={!weekly} onClick={() => setWeekly(false)}>Daily</Pick><Pick on={weekly} onClick={() => setWeekly(true)}>Weekly</Pick></div>
        </div>
      </div>

      <div ref={box} className="glass-plot relative mt-4 overflow-hidden">
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block touch-pan-y" role="img" aria-label="Balance of each account over time"
          onPointerLeave={() => setHover(undefined)}
          onPointerMove={(e) => { const px = e.clientX - e.currentTarget.getBoundingClientRect().left; setHover(rows.reduce((b, d, i) => (Math.abs(x(d.date) - px) < Math.abs(x(rows[b].date) - px) ? i : b), 0)); }}>
          {ticks.map((v) => <g key={v}><line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} className="stroke-line-soft" /><text x={PAD.l - 6} y={y(v) + 4} textAnchor="end" className="fill-muted text-[11px]">{short(v)}</text></g>)}
          <defs><linearGradient id="bal-total" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={COLORS[0]} stopOpacity={0.16} /><stop offset="1" stopColor={COLORS[0]} stopOpacity={0} /></linearGradient></defs>
          {shown.some((s) => s.id === "total") && <path d={`${line(series[series.length - 1].get)}L${x(rows[rows.length - 1].date)},${H - PAD.b}L${x(rows[0].date)},${H - PAD.b}Z`} fill="url(#bal-total)" />}
          {shown.map((s) => <path key={s.id} d={line(s.get)} fill="none" stroke={s.color} strokeWidth={s.id === "total" ? 2.25 : 1.75} strokeDasharray={s.id === "total" ? "5 4" : undefined} strokeLinecap="round" strokeLinejoin="round" />)}
          {hover !== undefined && <line x1={x(cur.date)} x2={x(cur.date)} y1={PAD.t} y2={H - PAD.b} className="stroke-strong" />}
          {hover !== undefined && shown.map((s) => { const v = s.get(cur); return v === undefined ? null : <circle key={s.id} cx={x(cur.date)} cy={y(v)} r={4} fill={s.color} />; })}
          <text x={PAD.l} y={H - 4} className="fill-muted text-[11px]">{fmt(rows[0].date)}</text>
          <text x={W - PAD.r} y={H - 4} textAnchor="end" className="fill-muted text-[11px]">{fmt(rows[rows.length - 1].date)}</text>
        </svg>
        {hover !== undefined && (() => { const tv = cur && series[series.length - 1].get(cur); return tv === undefined ? null : (
          <div className="glass pointer-events-none absolute top-2 px-3 py-1.5 text-[12px]" style={{ left: Math.min(Math.max(x(cur.date) - 56, 4), W - 124) }}>
            <p className="text-muted">{fmt(cur.date)}</p><p className="num font-semibold text-ink">{inr(tv)}</p>
          </div>); })()}
      </div>

      <ul className="mt-3 grid gap-x-6 gap-y-1.5 text-[13px] sm:grid-cols-2">
        {series.map((s) => {
          const v = s.get(cur), a = s.get(first), b = s.get(last), hidden = off.includes(s.id);
          return (
            <li key={s.id}>
              <button type="button" aria-pressed={!hidden} onClick={() => setOff(hidden ? off.filter((i) => i !== s.id) : [...off, s.id])} className={cn("flex w-full items-center gap-2 text-left", hidden && "opacity-40")}>
                <i className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                <span className="min-w-0 flex-1 truncate">{s.label}</span>
                <span className="num font-medium text-ink">{v === undefined ? "–" : inr(v)}</span>
                {hover === undefined && a !== undefined && b !== undefined && <span className={cn("num w-20 text-right text-[12px]", b - a >= 0 ? "text-gain" : "text-loss")}>{b - a >= 0 ? "+" : ""}{short(b - a)}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-1 text-[12px] text-muted">{hover === undefined ? `Latest ${fmt(cur.date)}. Change shown is over ${range.v}. Tap a name to hide its line.` : fmt(cur.date)}</p>

      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 text-[13px] sm:grid-cols-4">
        <div className={stat}><p className="text-muted">Money in</p><p className="num mt-0.5 font-semibold text-gain">{inr(income)}</p></div>
        <div className={stat}><p className="text-muted">Spent</p><p className="num mt-0.5 font-semibold text-ink">{inr(spent)}</p></div>
        <div className={stat}><p className="text-muted">Net change</p><p className={cn("num mt-0.5 font-semibold", last.cashPaise >= first.cashPaise ? "text-gain" : "text-loss")}>{last.cashPaise >= first.cashPaise ? "+" : ""}{inr(last.cashPaise - first.cashPaise)}</p></div>
        <div className={stat}><p className="text-muted">Lowest total</p><p className="num mt-0.5 font-semibold text-ink">{inr(lowest.cashPaise)}</p><p className="text-[11px] text-muted">{fmt(lowest.date)}</p></div>
      </div>
    </div>
  );
}
