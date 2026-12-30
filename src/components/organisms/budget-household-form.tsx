"use client";

import { useEffect, useState } from "react";
import { Button, Input, RupeeInput, Select } from "../atoms";
import { FormField, InlineError } from "../molecules";
import type { Household } from "@/lib/budget-plan";
import { listPeople } from "@/lib/budget-plan-api";

export type HouseholdDraft = { name: string; a: string; b: string; incomeA: number; incomeB: number; bUser: number | null };

/** The two partners' names (free text, change them any time) and what each usually earns. A new month's plan starts from these incomes. */
export function BudgetHouseholdForm({ household, defaultA, pending, error, submitLabel, onSubmit }: {
  household: Household | null; defaultA?: string; pending?: boolean; error?: unknown; submitLabel: string;
  onSubmit: (d: HouseholdDraft) => void;
}) {
  const a = household?.members.find((m) => m.slot === "a"), b = household?.members.find((m) => m.slot === "b");
  const [d, setD] = useState<HouseholdDraft>({ name: household?.name ?? "", a: a?.name ?? defaultA ?? "", b: b?.name ?? "", incomeA: a?.income_paise ?? 0, incomeB: b?.income_paise ?? 0, bUser: b?.linked_user_id ?? null });
  const [people, setPeople] = useState<{ id: number; name: string }[]>([]);
  const canShare = !household?.shared_with_me;
  useEffect(() => { if (canShare) listPeople().then(setPeople, () => setPeople([])); }, [canShare]);
  const [touched, setTouched] = useState(false);
  const missing = !d.a.trim() || !d.b.trim();
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); setTouched(true); if (!missing) onSubmit({ ...d, a: d.a.trim(), b: d.b.trim(), name: d.name.trim() }); }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Partner A" error={touched && !d.a.trim() ? "Add a name" : undefined}>
          <Input value={d.a} maxLength={60} placeholder="Name" onChange={(e) => setD({ ...d, a: e.target.value })} autoFocus />
        </FormField>
        <FormField label="Partner B" error={touched && !d.b.trim() ? "Add a name" : undefined}>
          <Input value={d.b} maxLength={60} placeholder="Name" onChange={(e) => setD({ ...d, b: e.target.value })} />
        </FormField>
        <FormField label={`${d.a.trim() || "A"}'s usual monthly income`} hint="Start of each new month's plan; edit it per month later">
          <RupeeInput size="md" paise={d.incomeA} onPaise={(v) => setD((x) => ({ ...x, incomeA: v }))} aria-label="Partner A income" />
        </FormField>
        <FormField label={`${d.b.trim() || "B"}'s usual monthly income`}>
          <RupeeInput size="md" paise={d.incomeB} onPaise={(v) => setD((x) => ({ ...x, incomeB: v }))} aria-label="Partner B income" />
        </FormField>
      </div>
      <FormField label="Household name (optional)">
        <Input value={d.name} maxLength={60} placeholder="Home" onChange={(e) => setD({ ...d, name: e.target.value })} />
      </FormField>
      {canShare && people.length > 0 && (
        <FormField label="Share with" hint={`They can see and edit this budget planner as ${d.b.trim() || "partner B"}, including totals of what you spent in each category. Your transactions and other pages stay private.`}>
          <Select value={d.bUser == null ? "" : String(d.bUser)} aria-label="Share with" onChange={(e) => setD({ ...d, bUser: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Nobody</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </FormField>
      )}
      <InlineError error={error} />
      <div className="flex justify-end"><Button type="submit" loading={pending}>{submitLabel}</Button></div>
    </form>
  );
}
