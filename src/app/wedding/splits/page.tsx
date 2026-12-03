"use client";

import { Plus, Scales, Trash } from "@phosphor-icons/react";
import { useState } from "react";
import { Badge, Button, Input } from "@/components/atoms";
import { Card, EmptyState, SectionTitle } from "@/components/molecules";
import { Loaded, RecordDialog } from "@/components/organisms";
import { PageLayout } from "@/components/templates";
import { inr } from "@/lib/money";
import { choices, day, EVENTS_OR_BOTH, labelOf, nameOf, PAYMENT_MODES, send, useExpenses, useSave, useSplits, useTeam, type Split } from "@/lib/planner";
import { paise, type Field } from "@/lib/planner-form";

type Row = { label: string; amount: string; forName: string; owedBy: string };
const EMPTY: Row = { label: "", amount: "", forName: "", owedBy: "" };

function SplitDialog({ split, onClose }: { split: Split | null; onClose: () => void }) {
  const team = useTeam(), expenses = useExpenses(), save = useSave();
  const [rows, setRows] = useState<Row[]>(() => split?.items.map((i) => ({ label: i.label, amount: i.amountPaise ? String(i.amountPaise / 100) : "", forName: i.forName, owedBy: i.owedBy })) ?? [EMPTY]);
  const edit = (n: number, k: keyof Row, v: string) => setRows((r) => r.map((row, i) => (i === n ? { ...row, [k]: v } : row)));
  const itemised = rows.reduce((s, r) => s + (paise(r.amount) ?? 0), 0);
  const owes = new Map<string, number>();
  for (const r of rows) if (r.owedBy.trim()) owes.set(r.owedBy.trim(), (owes.get(r.owedBy.trim()) ?? 0) + (paise(r.amount) ?? 0));
  const fields: Field[] = [
    { name: "title", label: "What was bought", required: true, wide: true, placeholder: "Dress shopping" },
    { name: "event", label: "Event", type: "select", options: EVENTS_OR_BOTH },
    { name: "paidBy", label: "Paid by", type: "select", nullable: true, options: choices(team.rows) },
    { name: "date", label: "Date", type: "date" },
    { name: "totalPaise", label: "Bill total (₹)", type: "money", hint: "Leave empty to use the items' sum" },
    { name: "expenseId", label: "Linked expense", type: "select", nullable: true, hint: "Paybacks reuse its category", wide: true, options: expenses.rows.filter((e) => e.kind !== "incoming").map((e) => ({ value: e.id, label: e.item })) },
    { name: "notes", label: "Notes", type: "textarea" },
  ];
  return (
    <RecordDialog title={split ? "Edit split" : "Add split"} icon={Scales} fields={fields} initial={split ?? { event: "wedding", date: new Date().toISOString() }} onClose={onClose}
      onSave={(v) => save(async () => {
        if (rows.some((r) => !r.label.trim())) throw new Error("Give every item a label");
        if (rows.some((r) => paise(r.amount) === null)) throw new Error("Enter a valid price for every item");
        const total = (v.totalPaise as number) || itemised;
        if (total < itemised) throw new Error("Items add up to more than the bill total");
        const body = { ...v, totalPaise: total, items: rows.map((r) => ({ label: r.label.trim(), amountPaise: paise(r.amount), forName: r.forName.trim(), owedBy: r.owedBy.trim() })) };
        await (split ? send(`/splits/${split.id}`, "PATCH", body) : send("/splits", "POST", body));
      }, "Split saved")}
      onDelete={split ? () => save(() => send(`/splits/${split.id}`, "DELETE"), "Split deleted") : undefined} deleteMessage="Paybacks already recorded for it are removed from expenses too.">
      <SectionTitle action={<Button size="sm" variant="ghost" icon={Plus} onClick={() => setRows((r) => [...r, EMPTY])}>Add item</Button>}>Breakdown</SectionTitle>
      <div className="space-y-3">
        {rows.map((r, n) => (
          <div key={n} className="grid grid-cols-2 gap-2 border border-line p-3">
            <Input aria-label={`Item ${n + 1}`} placeholder="Item, e.g. Shirt" value={r.label} onChange={(e) => edit(n, "label", e.target.value)} />
            <Input aria-label={`Price of item ${n + 1}`} placeholder="Price (₹)" inputMode="decimal" value={r.amount} onChange={(e) => edit(n, "amount", e.target.value)} />
            <Input aria-label={`Item ${n + 1} is for`} placeholder="For (blank = me)" value={r.forName} onChange={(e) => edit(n, "forName", e.target.value)} />
            <div className="flex gap-2">
              <Input aria-label={`Who pays item ${n + 1} back`} placeholder="Pays me back" className="w-full min-w-0 flex-1" value={r.owedBy} onChange={(e) => edit(n, "owedBy", e.target.value)} />
              {rows.length > 1 && <Button variant="quiet" size="icon" icon={Trash} aria-label={`Remove item ${n + 1}`} onClick={() => setRows((all) => all.filter((_, i) => i !== n))} />}
            </div>
          </div>
        ))}
      </div>
      <p className="num mt-3 text-[13px] text-sub">Itemised {inr(itemised)}{[...owes].map(([name, p]) => ` · ${name} owes ${inr(p)}`)}</p>
    </RecordDialog>
  );
}

export default function Splits() {
  const q = useSplits(), team = useTeam(), save = useSave();
  const [editing, setEditing] = useState<{ split: Split | null }>(), [repaying, setRepaying] = useState<{ split: Split; name: string; owed: number }>();
  return (
    <PageLayout title="Splits" icon={Scales} error={q.error} description="Who owes you for shared bills" action={<Button icon={Plus} onClick={() => setEditing({ split: null })}>Add split</Button>}>
      <Loaded q={q}>
        {q.rows.length === 0 ? <EmptyState icon={Scales}>No splits yet. Add a bill you paid and note who owes you for what.</EmptyState> : (
          <div className="space-y-4">
            {q.rows.map((s) => (
              <Card key={s.id} title={s.title} action={<Button size="sm" variant="quiet" onClick={() => setEditing({ split: s })}>Edit</Button>}>
                <p className="text-[13px] text-muted">{[labelOf(EVENTS_OR_BOTH, s.event), s.paidBy && `Paid by ${nameOf(team.rows, s.paidBy)}`, day(s.date), `Bill ${inr(s.totalPaise)}`].filter(Boolean).join(" · ")}</p>
                <details className="mt-2 text-[13px]">
                  <summary className="cursor-pointer text-ink">{s.items.length} item{s.items.length === 1 ? "" : "s"}</summary>
                  <ul className="mt-1">{s.items.map((i, n) => <li key={n} className="flex justify-between gap-3 py-1"><span>{i.label} <span className="text-muted">· for {i.forName || "me"} · {i.owedBy ? `${i.owedBy} pays` : "I pay"}</span></span><span className="num">{inr(i.amountPaise)}</span></li>)}</ul>
                  {s.notes && <p className="whitespace-pre-wrap text-muted">{s.notes}</p>}
                </details>
                <ul className="mt-2 divide-y divide-line-soft border-t border-line">
                  {s.balances.map((b) => (
                    <li key={b.name} className="flex flex-wrap items-center gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{b.name}</p>
                        <p className="num text-xs text-muted">Owes {inr(b.owedPaise)}{b.repaidPaise > 0 && ` · paid ${inr(b.repaidPaise)}`}{b.writeOffPaise > 0 && ` · forgave ${inr(b.writeOffPaise)}`}</p>
                        {s.repayments.filter((r) => r.fromName.toLowerCase() === b.name.toLowerCase()).map((r) => (
                          <p key={r.id} className="num text-xs text-muted">+{inr(r.amountPaise)} on {day(r.date)} <button type="button" className="ml-2 text-ink underline" onClick={() => save(() => send(`/splits/${s.id}/repayments/${r.id}`, "DELETE"), "Payback undone")}>Undo</button></p>
                        ))}
                      </div>
                      {b.outstandingPaise > 0 ? <Button size="sm" variant="ghost" onClick={() => setRepaying({ split: s, name: b.name, owed: b.outstandingPaise })}>Paid back · {inr(b.outstandingPaise)}</Button> : <Badge variant="good">Settled</Badge>}
                    </li>
                  ))}
                  {s.balances.length === 0 && <li className="py-2.5 text-muted">Nobody owes you on this one.</li>}
                </ul>
              </Card>
            ))}
          </div>
        )}
      </Loaded>
      {editing && <SplitDialog split={editing.split} onClose={() => setEditing(undefined)} />}
      {repaying && <RecordDialog title={`${repaying.name} paid back`} subtitle={`${repaying.split.title} · still owed ${inr(repaying.owed)}`} icon={Scales} onClose={() => setRepaying(undefined)}
        initial={{ amountPaise: repaying.owed, date: new Date().toISOString() }}
        fields={[
          { name: "amountPaise", label: "Amount received (₹)", type: "money" },
          { name: "date", label: "Date", type: "date" },
          { name: "mode", label: "Mode", type: "select", nullable: true, options: PAYMENT_MODES },
          { name: "settle", label: "Forgive whatever is still short", type: "checkbox", wide: true },
        ]}
        onSave={(v) => save(async () => {
          const got = v.amountPaise as number;
          if (got > repaying.owed) throw new Error(`They only owe ${inr(repaying.owed)}`);
          if (!got && !v.settle) throw new Error("Enter what was received");
          await send(`/splits/${repaying.split.id}/repayments`, "POST", { ...v, fromName: repaying.name, settle: !!v.settle && got < repaying.owed });
        }, "Payback recorded")} />}
    </PageLayout>
  );
}
