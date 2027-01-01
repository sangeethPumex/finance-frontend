"use client";

import { useState } from "react";
import { PencilSimple, Trash } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";
import { inr } from "@/lib/money";
import { BUCKETS, accountLabel, frequency, lineProblem, percent, vendorPatch, type Account, type Line, type Row, type Vendor } from "@/lib/budget-plan";
import type { Category } from "@/lib/api";
import { Button, Input, RupeeInput, Select } from "../atoms";
import { Drawer, FormField, SectionTitle } from "../molecules";

const TYPES = [
  { v: "fixed", label: "Same every month" },
  { v: "estimated", label: "Estimate (low to high)" },
  { v: "tapering", label: "Tapers off" },
  { v: "ends", label: "Ends after a month" },
] as const;

const AMOUNT_LABEL = { fixed: "Amount", estimated: "Expected", tapering: "Normal, once settled", ends: "Each month" } as const;

const SPLIT_LABEL = { equal: "50 / 50", income: "By income", custom: "Custom %" } as const;

/** Every setting of one line. Each change is saved by the planner as it is made. */
function LineForm({ line: l, names, cats, vendors, accounts, onEdit }: { line: Line; names: [string, string]; cats: Category[]; vendors: Vendor[]; accounts: Account[]; onEdit: (patch: Partial<Line>) => void }) {
  const problem = lineProblem(l);
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-4">
      <FormField label="Name" className="col-span-2">
        <Input value={l.name} maxLength={80} invalid={!l.name.trim()} onChange={(e) => onEdit({ name: e.target.value })} />
      </FormField>
      <FormField label={AMOUNT_LABEL[l.amount_type]}>
        <RupeeInput size="md" paise={l.amount_paise} aria-label={AMOUNT_LABEL[l.amount_type]} onPaise={(v) => onEdit({ amount_paise: v })} invalid={/Amount|order/.test(problem)} />
      </FormField>
      <FormField label="How it behaves">
        <Select value={l.amount_type} aria-label="Amount type" onChange={(e) => {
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
        <FormField label="Low"><RupeeInput size="md" paise={l.low_paise ?? 0} aria-label="Low estimate" onPaise={(v) => onEdit({ low_paise: v })} invalid={/order/.test(problem)} /></FormField>
        <FormField label="High"><RupeeInput size="md" paise={l.high_paise ?? 0} aria-label="High estimate" onPaise={(v) => onEdit({ high_paise: v })} invalid={/order/.test(problem)} /></FormField>
      </>}
      {l.amount_type === "tapering" && <>
        <FormField label="Starts at"><RupeeInput size="md" paise={l.start_paise ?? 0} aria-label="Starting amount" onPaise={(v) => onEdit({ start_paise: v })} /></FormField>
        <FormField label="Settles in"><Input type="month" value={l.settles_month ?? ""} aria-label="Month it settles" onChange={(e) => onEdit({ settles_month: e.target.value || null })} invalid={!l.settles_month} /></FormField>
      </>}
      {l.amount_type === "ends" && (
        <FormField label="Last month"><Input type="month" value={l.ends_month ?? ""} aria-label="Last month" onChange={(e) => onEdit({ ends_month: e.target.value || null })} invalid={!l.ends_month} /></FormField>
      )}
      <FormField label="Group">
        <Select value={l.bucket} aria-label="Group" onChange={(e) => onEdit({ bucket: e.target.value as Line["bucket"] })}>
          {BUCKETS.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
        </Select>
      </FormField>
      <FormField label="Category" hint="Used to compare with what you spend">
        <Select searchable value={l.category_id ?? ""} aria-label="Category" onChange={(e) => onEdit({ category_id: e.target.value || null })}>
          <option value="">No category</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </FormField>
      <FormField label="Vendor" hint="Who it goes to">
        <Select searchable value={l.vendor_id ?? ""} aria-label="Vendor" onChange={(e) => onEdit(vendorPatch(l, vendors, e.target.value))}>
          <option value="">No vendor</option>
          {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </Select>
      </FormField>
      <FormField label="Paid from">
        <Select value={l.account_id ?? ""} aria-label="Paid from" onChange={(e) => onEdit({ account_id: e.target.value || null })}>
          <option value="">Not assigned</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{accountLabel(a)}</option>)}
        </Select>
      </FormField>
      <FormField label="Owner">
        <Select value={l.owner} aria-label="Owner" onChange={(e) => onEdit({ owner: e.target.value as Line["owner"] })}>
          <option value="shared">Shared</option>
          <option value="a">{names[0]}</option>
          <option value="b">{names[1]}</option>
        </Select>
      </FormField>
      {l.owner === "shared" && (
        <FormField label="Split">
          <Select value={l.split_mode} aria-label="Split" onChange={(e) => onEdit({ split_mode: e.target.value as Line["split_mode"] })}>
            {Object.entries(SPLIT_LABEL).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </Select>
        </FormField>
      )}
      {l.owner === "shared" && l.split_mode === "custom" && (
        <FormField label={`${names[0]}'s share %`}>
          <Input type="number" min={0} max={100} step={1} inputMode="numeric" value={String(l.split_a_bp / 100)}
            onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) onEdit({ split_a_bp: Math.round(Math.min(Math.max(v, 0), 100) * 100) }); }} />
        </FormField>
      )}
      <FormField label="Payment method" hint={l.on_card ? "Leaves your account with a later card bill" : undefined}>
        <Select value={l.on_card ? "card" : "bank"} aria-label="Payment method" onChange={(e) => onEdit({ on_card: e.target.value === "card" })}>
          <option value="bank">Bank account</option>
          <option value="card">Credit card</option>
        </Select>
      </FormField>
      <FormField label="Note" className="col-span-2">
        <Input value={l.note} maxLength={300} placeholder="Optional" onChange={(e) => onEdit({ note: e.target.value })} />
      </FormField>
    </div>
  );
}

/** One allocation: what it is and who carries it, with everything editable behind "Edit allocation". */
export function BudgetLineDrawer({ row, names, cats, vendors, accounts, readOnly, startEditing, original, onEdit, onDelete, onClose }: {
  row: Row; names: [string, string]; cats: Category[]; vendors: Vendor[]; accounts: Account[]; readOnly: boolean; startEditing?: boolean;
  /** What the plan first finalised allowed for this line; undefined when there is no baseline or the line came later. */
  original?: number;
  onEdit: (patch: Partial<Line>) => void; onDelete: () => void; onClose: () => void;
}) {
  const [editing, setEditing] = useState(!!startEditing);
  const l = row.line, problem = lineProblem(l), { range } = row;
  const group = BUCKETS.find((b) => b.key === l.bucket)!;
  const category = cats.find((c) => c.id === l.category_id)?.name;
  const vendor = vendors.find((v) => v.id === l.vendor_id)?.name;
  const account = accounts.find((a) => a.id === l.account_id);
  const facts: [string, string][] = [
    ["Group", group.label],
    ["Category", category ?? "No category"],
    ["Vendor", vendor ?? "No vendor"],
    ["Paid from", account ? accountLabel(account) : "Not assigned"],
    ["Owner", l.owner === "shared" ? "Shared" : names[l.owner === "a" ? 0 : 1]],
    ...(l.owner === "shared" ? [["Split", l.split_mode === "custom" ? `${l.split_a_bp / 100} / ${100 - l.split_a_bp / 100}` : SPLIT_LABEL[l.split_mode]] as [string, string]] : []),
    ["Frequency", frequency(l)],
    ["Payment method", l.on_card ? "Credit card" : "Bank account"],
    ...(original !== undefined && original !== range.expected_paise ? [["First finalised at", inr(original)] as [string, string]] : []),
    ...(l.note ? [["Note", l.note] as [string, string]] : []),
  ];
  return (
    <Drawer title={l.name || "Unnamed line"} subtitle={`${group.label} / ${l.name || "Unnamed line"}`} onClose={onClose}>
      <p className="num text-[32px] font-semibold leading-none">{inr(range.expected_paise)}</p>
      <p className="mt-2 text-[12px] text-muted">
        This month{range.low_paise !== range.high_paise && `, could be ${inr(range.low_paise)} to ${inr(range.high_paise)}`}
      </p>
      {problem && <p role="alert" className="mt-3 text-[12px] text-loss">{problem}. Not saved yet.</p>}

      <div className="mt-6">
        <SectionTitle>Contribution breakdown</SectionTitle>
        {([row.shareA, row.shareB] as const).map((v, i) => (
          <div key={i} className="mb-3 text-[13px]">
            <div className="flex justify-between gap-3"><span className="truncate">{names[i]}</span><span className="num font-semibold">{inr(v)}</span></div>
            <div className="mt-1 h-1 rounded-sm bg-tint"><div className="h-1 rounded-sm bg-ink" style={{ width: `${percent(v, range.expected_paise)}%` }} /></div>
          </div>
        ))}
      </div>

      <div className="mt-6 border-t border-line pt-4">
        {editing && !readOnly ? (
          <>
            <LineForm line={l} names={names} cats={cats} vendors={vendors} accounts={accounts} onEdit={onEdit} />
            <div className="mt-6 flex flex-wrap justify-between gap-2">
              <Button onClick={() => setEditing(false)}>Done</Button>
              <Button variant="quiet" icon={Trash} onClick={onDelete} className="hover:text-loss">Delete</Button>
            </div>
          </>
        ) : (
          <>
            <dl>
              {facts.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-line-soft py-2.5 text-[13px] last:border-0">
                  <dt className="text-muted">{k}</dt>
                  <dd className={cn("min-w-0 break-words text-right", k.startsWith("First") && "num")}>{v}</dd>
                </div>
              ))}
            </dl>
            {readOnly
              ? <p className="mt-4 text-[12px] text-muted">Choose Edit plan to change this.</p>
              : <Button icon={PencilSimple} onClick={() => setEditing(true)} className="mt-4">Edit allocation</Button>}
          </>
        )}
      </div>
    </Drawer>
  );
}
