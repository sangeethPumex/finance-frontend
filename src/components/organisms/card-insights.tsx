"use client";

import { CalendarCheck, ChartLineUp, CloudSlash, Lightning, ShieldWarning, type Icon } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";
import { KIND_LABEL, TONE_TEXT, type Insight, type InsightKind } from "@/lib/card-insights";
import type { Card } from "@/lib/api";
import { Button } from "../atoms";
import { Rich } from "./card-overview";

const KIND: Record<InsightKind, { icon: Icon; cls: string }> = {
  action: { icon: Lightning, cls: "text-critical" },
  risk: { icon: ShieldWarning, cls: "text-attention" },
  opportunity: { icon: CalendarCheck, cls: "text-informational" },
  observation: { icon: ChartLineUp, cls: "text-secondary" },
  data: { icon: CloudSlash, cls: "text-secondary" },
};

/** Ranked insights, most important first. Each says what happened, what it is worth, and what can be done. */
export function CardInsights({ items, onUpload, onPay }: { items: Insight[]; onUpload: (c: Card) => void; onPay: (c: Card) => void }) {
  if (items.length === 0) return null;
  return (
    <section className="mt-6">
      <div className="mb-3 flex items-baseline justify-between"><h2 className="text-[18px] font-semibold">Smart card insights</h2><span className="text-[13px] text-muted">{items.length} insight{items.length === 1 ? "" : "s"}, most important first</span></div>
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.map((i) => {
          const k = KIND[i.kind], I = k.icon;
          return (
            <li key={i.id} className="flex flex-col border border-line bg-surface p-4 sm:p-5">
              <div className={cn("flex items-center gap-1.5 text-[12px] font-medium", k.cls)}><I size={14} weight="bold" aria-hidden />{KIND_LABEL[i.kind]}</div>
              <h3 className="mt-2 text-[15px] font-semibold leading-snug">{i.title}</h3>
              {i.figure && <div className="mt-2"><div className="num text-[28px] font-semibold leading-none tracking-tight"><span className={i.tone ? TONE_TEXT[i.tone] : undefined}>{i.figure.value}</span>{i.figure.of && <span className="text-[16px] font-normal text-secondary">{i.figure.of}</span>}</div><div className="mt-1 text-[12px] text-secondary">{i.figure.label}</div></div>}
              {i.breakdown && (
                <dl className="mt-3 space-y-1 border-t border-line-soft pt-3 text-[12px]">
                  {i.breakdown.map((b) => <div key={b.label} className="flex justify-between gap-3"><dt className="truncate text-secondary">{b.label}</dt><dd className="num shrink-0">{b.value}</dd></div>)}
                </dl>
              )}
              {i.body && <p className="mt-3 text-[13px] leading-relaxed text-secondary"><Rich>{i.body}</Rich></p>}
              {i.action?.card && (
                <div className="mt-auto pt-4"><Button size="sm" variant="ghost" onClick={() => (i.action!.type === "upload" ? onUpload : onPay)(i.action!.card!)}>{i.action.label}</Button></div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
