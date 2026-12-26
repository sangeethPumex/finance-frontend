"use client";

import { useState } from "react";
import { Plus, Trash } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";
import { inr } from "@/lib/money";
import { BUCKETS, MAX_LINES, lineProblem, type Bucket, type Line, type Row } from "@/lib/budget-plan";
import type { Category } from "@/lib/api";
import { Button, Input, RupeeInput, Select } from "../atoms";
import { Card, FormField } from "../molecules";

const TYPES = [
  { v: "fixed", label: "Same every month" },
  { v: "estimated", label: "Estimate (low to high)" },
  { v: "tapering", label: "Tapers off" },
  { v: "ends", label: "Ends after a month" },
] as const;

const AMOUNT_LABEL = { fixed: "Amount", estimated: "Expected", tapering: "Normal, once settled", ends: "Each month" } as const;

/** One editable line: its name and amount up front, who owns it and how its amount behaves underneath, and what it comes to this month. */
function LineRow({ row, names, cats, onEdit, onDelete }: { row: Row; names: [string, string]; cats: Category[]; onEdit: (patch: Partial<Line>) => void; onDelete: () => void }) {
  const l = row.line, problem = lineProblem(l);
  const nameBad = !l.name.trim();
  const range = row.range, uncertain = range.low_paise !== range.high_paise;
  const sharedSplit = l.owner === "shared";
  return (
    <li className="border-b border-line-soft py-4 last:border-b-0">
      <div className="flex items-start gap-2">
        <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,1fr)_11rem]">
          <Input size="md" value={l.name} maxLength={80} invalid={nameBad} aria-label="Line name" placeholder="Name" onChange={(e) => onEdit({ name: e.target.value })} />
          <div>
            <RupeeInput size="md" paise={l.amount_paise} aria-label={AMOUNT_LABEL[l.amount_type]} onPaise={(v) => onEdit({ amount_paise: v })} invalid={!!problem && /Amount|order/.test(problem)} />
            <p className="mt-1 text-right text-[11px] text-faint">{AMOUNT_LABEL[l.amount_type]}</p>
          </div>
        </div>
        <Button variant="quiet" size="icon" icon={Trash} aria-label={`Delete ${l.name || "line"}`} onClick={onDelete} className="mt-0.5 shrink-0 hover:text-loss" />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
        <FormField label="Whose">
          <Select size="sm" value={l.owner} aria-label="Owner" onChange={(e) => onEdit({ owner: e.target.value as Line["owner"] })}>
            <option value="shared">Shared</option>
            <option value="a">{names[0]}</option>
            <option value="b">{names[1]}</option>
          </Select>
        </FormField>
        {sharedSplit && (
          <FormField label="Split">
            <Select size="sm" value={l.split_mode} aria-label="Split" onChange={(e) => onEdit({ split_mode: e.target.value as Line["split_mode"] })}>
              <option value="equal">50 / 50</option>
              <option value="income">By income</option>
              <option value="custom">Custom %</option>
            </Select>
          </FormField>
        )}
        {sharedSplit && l.split_mode === "custom" && (
          <FormField label={`${names[0]}'s share %`}>
            <Input size="sm" type="number" min={0} max={100} step={1} inputMode="numeric" value={String(l.split_a_bp / 100)} aria-label={`${names[0]}'s share in percent`}
              onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) onEdit({ split_a_bp: Math.round(Math.min(Math.max(v, 0), 100) * 100) }); }} />
          </FormField>
        )}
        <FormField label="How it behaves">
          <Select size="sm" value={l.amount_type} aria-label="Amount type" onChange={(e) => {
            const t = e.target.value as Line["amount_type"];
            // Switching type starts the new fields from something sensible, so the line stays valid.
            onEdit({
              amount_type: t,
              low_paise: t === "estimated" ? (l.low_paise ?? Math.round(l.amount_paise * 0.7)) : l.low_paise,
              high_paise: t === "estimated" ? (l.high_paise ?? Math.round(l.amount_paise * 1.4)) : l.high_paise,
              start_paise: t === "tapering" ? (l.start_paise ?? l.amount_paise) : l.start_paise,
            });
          }}>
            {TYPES.map((t) => <option key={t.v} value={t.v}>{t.label}</option>)}
          </Select>
        </FormField>
        {l.amount_type === "estimated" && <>
          <FormField label="Low"><RupeeInput paise={l.low_paise ?? 0} aria-label="Low estimate" onPaise={(v) => onEdit({ low_paise: v })} invalid={!!problem && /order/.test(problem)} /></FormField>
          <FormField label="High"><RupeeInput paise={l.high_paise ?? 0} aria-label="High estimate" onPaise={(v) => onEdit({ high_paise: v })} invalid={!!problem && /order/.test(problem)} /></FormField>
        </>}
        {l.amount_type === "tapering" && <>
          <FormField label="Starts at"><RupeeInput paise={l.start_paise ?? 0} aria-label="Starting amount" onPaise={(v) => onEdit({ start_paise: v })} /></FormField>
          <FormField label="Settles in"><Input size="sm" type="month" value={l.settles_month ?? ""} aria-label="Month it settles" onChange={(e) => onEdit({ settles_month: e.target.value || null })} invalid={!l.settles_month} /></FormField>
        </>}
        {l.amount_type === "ends" && (
          <FormField label="Last month"><Input size="sm" type="month" value={l.ends_month ?? ""} aria-label="Last month" onChange={(e) => onEdit({ ends_month: e.target.value || null })} invalid={!l.ends_month} /></FormField>
        )}
        <FormField label="Group">
          <Select size="sm" value={l.bucket} aria-label="Group" onChange={(e) => onEdit({ bucket: e.target.value as Bucket })}>
            {BUCKETS.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
          </Select>
        </FormField>
        <FormField label="Category">
          <Select size="sm" searchable value={l.category_id ?? ""} aria-label="Category" onChange={(e) => onEdit({ category_id: e.target.value || null })}>
            <option value="">No category</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </FormField>
        <label className="flex min-h-9 items-center gap-2 self-end text-[13px] text-sub">
          <input type="checkbox" checked={l.on_card} onChange={(e) => onEdit({ on_card: e.target.checked })} className="size-4 accent-[#1c1c1b]" />
          Paid on a card
        </label>
      </div>

      <p className={cn("num mt-3 text-[12px]", problem ? "text-loss" : "text-muted")} role={problem ? "alert" : undefined}>
        {problem ? `${problem}. Not saved yet.` : <>
          This month <b className="text-ink">{inr(range.expected_paise)}</b>
          {uncertain && <> (could be {inr(range.low_paise)} to {inr(range.high_paise)})</>}
          {" · "}{names[0]} {inr(row.shareA)} · {names[1]} {inr(row.shareB)}
          {l.on_card && " · leaves your account with a later card bill"}
        </>}
      </p>
    </li>
  );
}

/** Every line of the plan, one card per group, each with its subtotal and a quick add. */
export function BudgetLines({ rows, names, cats, adding, onEdit, onDelete, onAdd }: {
  rows: Row[]; names: [string, string]; cats: Category[]; adding: boolean;
  onEdit: (id: string, patch: Partial<Line>) => void; onDelete: (line: Line) => void; onAdd: (bucket: Bucket, name: string) => Promise<boolean>;
}) {
  const full = rows.length >= MAX_LINES;
  return (
    <div className="space-y-4">
      {BUCKETS.map((g) => {
        const mine = rows.filter((r) => r.line.bucket === g.key);
        const total = mine.reduce((a, r) => a + r.range.expected_paise, 0);
        return (
          <Card key={g.key} title={g.label} padding="md" action={<span className="num text-[13px] font-semibold">{inr(total)}</span>}>
            {g.hint && <p className="-mt-2 mb-2 text-[12px] text-muted">{g.hint}</p>}
            {mine.length > 0 && (
              <ul>
                {mine.map((r) => <LineRow key={r.line.id} row={r} names={names} cats={cats} onEdit={(p) => onEdit(r.line.id, p)} onDelete={() => onDelete(r.line)} />)}
              </ul>
            )}
            <AddLine label={g.label} example={g.example} disabled={adding || full} onAdd={(name) => onAdd(g.key, name)} />
          </Card>
        );
      })}
      {full && <p className="text-[12px] text-muted">A plan holds up to {MAX_LINES} lines.</p>}
    </div>
  );
}

function AddLine({ label, example, disabled, onAdd }: { label: string; example: string; disabled: boolean; onAdd: (name: string) => Promise<boolean> }) {
  const [name, setName] = useState("");
  const go = async () => { const n = name.trim(); if (n && (await onAdd(n))) setName(""); };
  return (
    <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void go(); }}>
      <Input size="md" value={name} maxLength={80} placeholder={`New line, e.g. ${example}`} aria-label={`New line in ${label}`} onChange={(e) => setName(e.target.value)} className="min-w-0 flex-1" />
      <Button type="submit" variant="ghost" icon={Plus} disabled={disabled || !name.trim()}>Add</Button>
    </form>
  );
}
