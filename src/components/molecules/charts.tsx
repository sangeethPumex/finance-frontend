import { useId } from "react";
import { cn } from "@/lib/cn";

export const toneText = { good: "text-gain", bad: "text-loss", warn: "text-warn", info: "text-info", neutral: "text-ink" } as const;
export const toneBg = { good: "bg-gain", bad: "bg-loss", warn: "bg-warn", info: "bg-info", neutral: "bg-ink" } as const;
export const toneSoft = { good: "bg-gain-bg", bad: "bg-loss-bg", warn: "bg-warn-bg", info: "bg-info-bg", neutral: "bg-surface" } as const;
/** Icon chip: a light tint of the tone with the tone as the glyph colour. */
export const toneChip = { good: "bg-gain/10 text-gain", bad: "bg-loss/10 text-loss", warn: "bg-warn/10 text-warn", info: "bg-info/10 text-info", neutral: "bg-tint text-ink" } as const;

/** Monotone cubic through the points: smooth, but never overshoots a flat stretch into a bump. */
export const smooth = (pts: number[][]) => {
  const n = pts.length;
  if (n < 3) return pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join("");
  const dx = pts.slice(1).map((p, i) => p[0] - pts[i][0]), sl = pts.slice(1).map((p, i) => (dx[i] ? (p[1] - pts[i][1]) / dx[i] : 0));
  const m = pts.map((_, i) => (i === 0 ? sl[0] : i === n - 1 ? sl[n - 2] : sl[i - 1] * sl[i] <= 0 ? 0 : (sl[i - 1] + sl[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (sl[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / sl[i], b = m[i + 1] / sl[i], h = Math.hypot(a, b);
    if (h > 3) { m[i] = (3 * a / h) * sl[i]; m[i + 1] = (3 * b / h) * sl[i]; }
  }
  return pts.slice(1).reduce((d, p, i) => `${d}C${(pts[i][0] + dx[i] / 3).toFixed(1)},${(pts[i][1] + m[i] * dx[i] / 3).toFixed(1)} ${(p[0] - dx[i] / 3).toFixed(1)},${(p[1] - m[i + 1] * dx[i] / 3).toFixed(1)} ${p[0].toFixed(1)},${p[1].toFixed(1)}`, `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`);
};

/** Smooth line chart of a series with a soft gradient fill, stretched to its box. */
export function AreaChart({ values, label, className, color = "var(--color-ink)" }: { values: number[]; label: string; className?: string; color?: string }) {
  const id = useId(), max = Math.max(...values, 1), n = Math.max(values.length - 1, 1);
  const d = smooth(values.map((v, i) => [(i / n) * 100, 38 - (v / max) * 36]));
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label={label} className={cn("h-40 w-full", className)}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity={0.22} /><stop offset="1" stopColor={color} stopOpacity={0} /></linearGradient></defs>
      {values.length > 0 && <path d={`${d}L100,40L0,40Z`} fill={`url(#${id})`} />}
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export const PALETTE = ["#1c1c1b", "#1f8a5b", "#c98a12", "#a9a7a1"];

/** Ring split into slices; the centre shows a caption. */
export function Donut({ slices, label, center }: { slices: { name: string; value: number }[]; label: string; center?: React.ReactNode }) {
  const total = slices.reduce((t, s) => t + s.value, 0);
  let acc = 0;
  return (
    <div className="flex items-center gap-6">
      <div className="relative size-36 shrink-0">
        <svg viewBox="0 0 36 36" role="img" aria-label={label} className="size-full -rotate-90">
          <circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--color-tint)" strokeWidth="4" />
          {total > 0 && slices.map((s, i) => {
            const len = (Math.max(s.value, 0) / total) * 100, off = acc;
            acc += len;
            return <circle key={s.name} cx="18" cy="18" r="15.9" fill="none" stroke={PALETTE[i % PALETTE.length]} strokeWidth="4" pathLength={100} strokeDasharray={`${len} ${100 - len}`} strokeDashoffset={-off} />;
          })}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">{center}</div>
      </div>
      <ul className="min-w-0 flex-1 space-y-2 text-[13px]">
        {slices.map((s, i) => (
          <li key={s.name} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0" style={{ background: PALETTE[i % PALETTE.length] }} />
            <span className="flex-1 truncate text-sub">{s.name}</span>
            <span className="num text-muted">{total > 0 ? Math.round((Math.max(s.value, 0) / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Horizontal progress toward a limit, coloured by tone. */
export function Meter({ ratio, tone }: { ratio: number; tone: keyof typeof toneBg }) {
  return (
    <div className="h-1.5 w-full bg-tint" role="progressbar" aria-valuenow={Math.round(ratio * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full transition-[width] duration-500 ease-out", toneBg[tone])} style={{ width: `${Math.min(Math.max(ratio, 0), 1) * 100}%` }} />
    </div>
  );
}
