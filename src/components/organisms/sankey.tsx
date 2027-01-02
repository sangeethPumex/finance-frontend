"use client";

import { useEffect, useState } from "react";
import type { Flow, FlowTone } from "@/lib/api";
import { inr } from "@/lib/money";

export const TONE_COLOR: Record<FlowTone, string> = {
  income: "var(--chart-income, #1f8a5b)", spend: "var(--chart-spend, #c62828)", discretionary: "var(--chart-discretionary, #ef7b7b)", invest: "var(--chart-invest, #3b6fd4)", gap: "#c98a12", net: "#0e9aa7", card: "#7c3aed",
};

const NODE = 10, GAP = 8;
const FIXED = { W: 900, H: 340, LX: 160, EDGE: 170, chars: 20, name: 11, value: 10 };
/** Drawn at the width it is given, one unit to the pixel, so labels stay their true size. A phone gets narrower margins and shorter names. */
const fitted = (w: number) => {
  const W = Math.max(w, 320), narrow = W < 560;
  return { W, H: narrow ? 300 : 320, LX: narrow ? 84 : 150, EDGE: narrow ? 112 : 190, chars: narrow ? 12 : 24, name: narrow ? 11 : 13, value: narrow ? 10 : 12 };
};
/** The least room a node gets, so the two lines of its label never run into the next one's. */
const SLOT = 20;

type Placed = { flow: Flow; y: number; h: number };

function place(flows: Flow[], k: number): Placed[] {
  let y = 0;
  return flows.map((flow) => { const h = Math.max(flow.paise * k, 2), slot = Math.max(h, SLOT); const p = { flow, y: y + (slot - h) / 2, h }; y += slot + GAP; return p; });
}
/** The largest scale at which a column still fits the height once small nodes have taken their slots. */
function scale(flows: Flow[], H: number) {
  const room = H - GAP * (flows.length - 1);
  let k = room / flows.reduce((t, f) => t + f.paise, 0);
  for (let i = 0; i < 4; i++) {
    const big = flows.filter((f) => f.paise * k > SLOT);
    const sum = big.reduce((t, f) => t + f.paise, 0);
    if (sum > 0) k = Math.min(k, Math.max(room - (flows.length - big.length) * SLOT, SLOT) / sum);
  }
  return k;
}
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Three-column money flow: sources, one pool of available money, destinations. Click a node or flow to select it. */
export function Sankey({ sources, dests, income, selected, onSelect, fit }: { sources: Flow[]; dests: Flow[]; income: number; selected?: string; onSelect: (f: Flow) => void; fit?: boolean }) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(900);
  useEffect(() => {
    if (!fit || !box) return;
    const seen = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    seen.observe(box);
    return () => seen.disconnect();
  }, [fit, box]);
  const { W, H, LX, EDGE, chars, name, value } = fit ? fitted(width) : FIXED, narrow = W < 560, MX = W / 2 - NODE / 2, RX = W - EDGE;
  const total = sources.reduce((t, f) => t + f.paise, 0);
  if (total <= 0) return null;
  const k = Math.min(scale(sources, H), dests.length ? scale(dests, H) : Infinity);
  const left = place(sources, k), right = place(dests, k);
  const poolH = total * k, poolY = Math.max((H - poolH) / 2, 20);
  // A very long column grows the drawing rather than being cut off.
  const height = Math.max(H, ...[...left, ...right].map((n) => n.y + n.h + SLOT / 2), poolY + poolH);

  let lo = poolY, ro = poolY;
  const links = [
    ...left.map((n) => { const h = n.flow.paise * k, from = n.y + n.h / 2, to = lo + h / 2; lo += h; return { n, h, x0: LX + NODE, y0: from, x1: MX, y1: to, a: n.flow.name, b: "Available money" }; }),
    ...right.map((n) => { const h = n.flow.paise * k, from = ro + h / 2, to = n.y + n.h / 2; ro += h; return { n, h, x0: MX + NODE, y0: from, x1: RX, y1: to, a: "Available money", b: n.flow.name }; }),
  ];
  const clickable = (f: Flow) => ({
    role: "button" as const, tabIndex: 0, style: { cursor: "pointer" }, onClick: () => onSelect(f),
    onKeyDown: (e: React.KeyboardEvent) => (e.key === "Enter" || e.key === " ") && onSelect(f),
  });

  return (
    // A fixed drawing is unreadable squeezed into a phone width, so unless it is fitted it scrolls sideways inside its card.
    <div ref={setBox} className="overflow-x-auto"><svg viewBox={`0 0 ${W} ${height}`} role="group" aria-label="Money flow from income sources to spending categories" className={fit ? "block h-auto w-full" : "h-auto w-full min-w-160"}>
      {links.map(({ n, h, x0, y0, x1, y1, a, b }, i) => {
        const mid = (x0 + x1) / 2, t = Math.max(h, 1) / 2;
        // A filled ribbon, not a wide stroke: a thick stroke on a short curve bulges and folds over itself.
        return (
          <path key={i} d={`M${x0},${y0 - t} C${mid},${y0 - t} ${mid},${y1 - t} ${x1},${y1 - t} V${y1 + t} C${mid},${y1 + t} ${mid},${y0 + t} ${x0},${y0 + t} Z`} fill={TONE_COLOR[n.flow.tone]}
            opacity={!selected ? 0.3 : selected === n.flow.id ? 0.65 : 0.06} {...clickable(n.flow)}>
            <title>{`${a} → ${b}: ${inr(n.flow.paise)}`}</title>
          </path>
        );
      })}
      <rect x={MX} y={poolY} width={NODE} height={poolH} fill="var(--color-ink)" />
      <text x={MX + NODE / 2} y={poolY - 8} textAnchor="middle" fontSize={value} fill="var(--color-sub)">{narrow ? inr(total) : `Available money · ${inr(total)}`}</text>
      {left.map(({ flow, y, h }) => (
        <g key={flow.id} {...clickable(flow)}>
          <rect x={LX} y={y} width={NODE} height={h} fill={TONE_COLOR[flow.tone]} opacity={selected && selected !== flow.id ? 0.3 : 1} />
          <text x={LX - 8} y={y + h / 2 - 2} textAnchor="end" fontSize={name} fill="var(--color-ink)">{clip(flow.name, chars)}</text>
          <text x={LX - 8} y={y + h / 2 + 11} textAnchor="end" fontSize={value} fill="var(--color-muted)">{inr(flow.paise)}</text>
          <title>{`${flow.name}: ${inr(flow.paise)}`}</title>
        </g>
      ))}
      {right.map(({ flow, y, h }) => (
        <g key={flow.id} {...clickable(flow)}>
          <rect x={RX} y={y} width={NODE} height={h} fill={TONE_COLOR[flow.tone]} opacity={selected && selected !== flow.id ? 0.3 : 1} />
          <text x={RX + NODE + 8} y={y + h / 2 - 2} fontSize={name} fill="var(--color-ink)" fontWeight={selected === flow.id ? 600 : 400}>{clip(flow.name, chars)}</text>
          <text x={RX + NODE + 8} y={y + h / 2 + 12} fontSize={value} fill="var(--color-muted)">{inr(flow.paise)}{income > 0 ? ` · ${Math.round((flow.paise / income) * 100)}%` : ""}</text>
          <title>{`${flow.name}: ${inr(flow.paise)}`}</title>
        </g>
      ))}
    </svg></div>
  );
}
