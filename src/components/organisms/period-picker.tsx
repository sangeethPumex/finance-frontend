"use client";

import { useState } from "react";
import type { PeriodKey } from "@/lib/api";
import { DatePicker } from "../molecules/date-picker";
import { Tabs } from "../molecules/tabs";

const PERIODS: { value: PeriodKey; label: string }[] = [
  { value: "month", label: "This month" }, { value: "last", label: "Last month" }, { value: "3m", label: "3 months" }, { value: "custom", label: "Custom" },
];

/** The chosen period, with the dates of a custom one. incomplete: custom is chosen and a date is still missing. */
export function usePeriod() {
  const [period, setPeriod] = useState<PeriodKey>("month");
  const [custom, setCustom] = useState({ from: "", to: "" });
  return { period, setPeriod, custom, setCustom, incomplete: period === "custom" && (!custom.from || !custom.to) };
}

export function PeriodPicker({ period, setPeriod, custom, setCustom }: ReturnType<typeof usePeriod>) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {period === "custom" && (
        <>
          <DatePicker size="sm" aria-label="From" placeholder="From" max={custom.to || undefined} value={custom.from} onChange={(from) => setCustom({ ...custom, from })} className="min-w-36" />
          <DatePicker size="sm" aria-label="To" placeholder="To" min={custom.from || undefined} value={custom.to} onChange={(to) => setCustom({ ...custom, to })} className="min-w-36" />
        </>
      )}
      <Tabs<PeriodKey> value={period} items={PERIODS} onChange={setPeriod} />
    </div>
  );
}
