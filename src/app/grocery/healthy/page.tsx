"use client";

import { useState } from "react";
import { Leaf, MagnifyingGlass } from "@phosphor-icons/react";
import { Badge, Button, Input } from "@/components/atoms";
import { Card, EmptyState, RowSkeleton } from "@/components/molecules";
import { PageLayout } from "@/components/templates";
import { type HealthyItem, useHealthyScan } from "@/lib/api";

const TONE = { healthy: "good", okay: "warn", indulgent: "bad" } as const;
const IDEAS = ["salad", "grilled chicken", "biryani", "dosa", "bowl", "pizza"];

export default function HealthyMenu() {
  const [q, setQ] = useState("");
  const scan = useHealthyScan(), items = scan.data as HealthyItem[] | undefined;
  const go = (query: string) => { setQ(query); if (query.trim()) scan.mutate(query.trim()); };

  return (
    <PageLayout title="Healthy Menu" icon={Leaf} error={scan.error} description="Search Swiggy Food for a dish or cuisine. AI rates each item from its name, so treat the scores as a guide, not nutrition facts">
      <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); go(q); }}>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Try biryani, salad, dosa…" maxLength={80} aria-label="Dish or cuisine" />
        <Button type="submit" icon={MagnifyingGlass} loading={scan.isPending}>Scan menu</Button>
      </form>
      <div className="mb-4 flex flex-wrap gap-2">
        {IDEAS.map((i) => <button key={i} type="button" onClick={() => go(i)} className="rounded-sm border border-line px-2 py-1 text-xs text-sub hover:bg-tint">{i}</button>)}
      </div>
      <Card title="Results" icon={Leaf}>
        {scan.isPending ? <RowSkeleton /> : !items
          ? <EmptyState icon={Leaf}>Search a dish to see which options are healthiest</EmptyState>
          : items.length === 0
            ? <EmptyState icon={Leaf}>No menu items found for “{q}”</EmptyState>
            : <ul className="divide-y divide-line">
              {items.map((it) => (
                <li key={it.name + it.restaurant} className="flex items-center gap-3 py-3">
                  <Badge variant={TONE[it.verdict]} className="w-9 justify-center tabular-nums">{it.score}</Badge>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium">{it.name}</p>
                    <p className="truncate text-xs text-sub">{it.restaurant} · {it.why}</p>
                  </div>
                  {it.price > 0 && <span className="text-[13px] tabular-nums">₹{Math.round(it.price)}</span>}
                </li>
              ))}
            </ul>}
      </Card>
    </PageLayout>
  );
}
