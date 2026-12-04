"use client";

import { Plus, Wallet } from "@phosphor-icons/react";
import { useState } from "react";
import { Badge, Button } from "@/components/atoms";
import { DatePicker, SectionTitle, StatCard } from "@/components/molecules";
import { BankPayments, DataTable, FilePicker, FilterSelect, Loaded, ReceiptGrid, RecordDialog, SearchBox, uploadAll } from "@/components/organisms";
import { PageLayout } from "@/components/templates";
import { inr } from "@/lib/money";
import { choices, day, EVENTS_OR_BOTH, EXPENSE_STATUSES, labelOf, matches, nameOf, PAYMENT_MODES, send, useCategories, useExpenses, useReceipts, useSave, useTeam, useVendors, type Expense } from "@/lib/planner";
import { toDay, type Field } from "@/lib/planner-form";

const NO_FILTER = { q: "", event: "", status: "", categoryId: "", paidBy: "", from: "", to: "" };
const amount = (e: Expense) => e.actualPaise || e.estimatedPaise;

/** Paid always includes the advance, and the status follows the money. */
function derive(v: Record<string, unknown>) {
  const n = (k: string) => v[k] as number;
  const paidPaise = Math.max(n("paidPaise"), n("advancePaise")), total = n("actualPaise") || n("estimatedPaise");
  const status = total > 0 && paidPaise >= total ? "paid" : paidPaise > 0 ? "partially_paid" : v.status === "paid" || v.status === "partially_paid" ? "booked" : v.status;
  return { ...v, paidPaise, status };
}

function ExpenseDialog({ expense, onClose }: { expense: Expense | null; onClose: () => void }) {
  const categories = useCategories(), vendors = useVendors(), team = useTeam(), receipts = useReceipts(), save = useSave();
  const [files, setFiles] = useState<File[]>([]);
  const fields: Field[] = [
    { name: "item", label: "Item", required: true, wide: true, placeholder: "Caterer advance" },
    { name: "categoryId", label: "Category", type: "select", nullable: true, options: choices(categories.rows) },
    { name: "vendorId", label: "Vendor", type: "select", nullable: true, options: choices(vendors.rows) },
    { name: "event", label: "Event", type: "select", options: EVENTS_OR_BOTH },
    { name: "status", label: "Status", type: "select", options: EXPENSE_STATUSES },
    { name: "estimatedPaise", label: "Estimated (₹)", type: "money" },
    { name: "actualPaise", label: "Total, final (₹)", type: "money" },
    { name: "advancePaise", label: "Advance paid (₹)", type: "money" },
    { name: "paidPaise", label: "Paid so far (₹)", type: "money", hint: "Including the advance" },
    { name: "paidBy", label: "Paid by", type: "select", nullable: true, options: choices(team.rows) },
    { name: "paymentMode", label: "Payment mode", type: "select", nullable: true, options: PAYMENT_MODES },
    { name: "date", label: "Date", type: "date" },
    { name: "dueDate", label: "Due date", type: "date" },
    { name: "notes", label: "Notes", type: "textarea" },
  ];
  const attached = expense ? receipts.rows.filter((r) => r.expenseId === expense.id) : [];
  return (
    <RecordDialog title={expense ? "Edit expense" : "Add expense"} icon={Wallet} fields={fields} onClose={onClose}
      initial={expense ?? { event: "wedding", status: "planned", date: new Date().toISOString() }}
      onSave={(v) => save(async () => {
        const saved = expense ? (await send(`/expenses/${expense.id}`, "PATCH", derive(v)), expense) : await send<Expense>("/expenses", "POST", derive(v));
        await uploadAll(files, saved.id); // reports its own failures; the expense is already saved
      }, expense ? "Expense updated" : "Expense added")}
      onDelete={expense ? () => save(() => send(`/expenses/${expense.id}`, "DELETE"), "Expense deleted") : undefined}
      deleteMessage="This removes the expense from your totals. Linked receipts stay in the gallery.">
      {expense && <BankPayments expenseId={expense.id} paidPaise={expense.paidPaise} />}
      <SectionTitle>Receipts</SectionTitle>
      <ReceiptGrid receipts={attached} className="mb-3 !grid-cols-4" />
      <div className="flex flex-wrap items-center gap-3">
        <FilePicker label="Attach files" onFiles={(f) => setFiles((old) => [...old, ...f])} />
        {files.length > 0 && <span className="text-xs text-muted">{files.map((f) => f.name).join(", ")} (uploads on save)</span>}
      </div>
    </RecordDialog>
  );
}

export default function Expenses() {
  const q = useExpenses(), categories = useCategories(), vendors = useVendors(), team = useTeam();
  const [f, setF] = useState(NO_FILTER);
  const [sort, setSort] = useState<{ field: string; dir: "asc" | "desc" }>({ field: "date", dir: "desc" });
  const [editing, setEditing] = useState<{ expense: Expense | null }>();
  const set = (k: keyof typeof NO_FILTER) => (v: string) => setF((old) => ({ ...old, [k]: v }));
  const value = (e: Expense) => (sort.field === "amount" ? amount(e) : Date.parse(e.date ?? "") || 0);
  const rows = q.rows.filter((e) =>
    matches(f.q, e.item, e.notes, nameOf(vendors.rows, e.vendorId)) && (!f.event || e.event === f.event) && (!f.status || e.status === f.status) &&
    (!f.categoryId || e.categoryId === f.categoryId) && (!f.paidBy || e.paidBy === f.paidBy) &&
    (!f.from || toDay(e.date) >= f.from) && (!f.to || (!!e.date && toDay(e.date) <= f.to)),
  ).sort((a, b) => (value(a) - value(b)) * (sort.dir === "asc" ? 1 : -1));
  const spend = rows.filter((e) => e.kind !== "incoming");
  const sum = (pick: (e: Expense) => number | undefined, from = spend) => inr(from.reduce((n, e) => n + (pick(e) ?? 0), 0));
  return (
    <PageLayout title="Expenses" icon={Wallet} error={q.error} description="Everything you've spent or planned to spend" action={<Button icon={Plus} onClick={() => setEditing({ expense: null })}>Add expense</Button>}>
      <Loaded q={q}>
        <div className="mb-4 grid grid-cols-2 gap-4 xl:grid-cols-5">
          <StatCard label="Estimated" value={sum((e) => e.estimatedPaise)} />
          <StatCard label="Actual" value={sum((e) => e.actualPaise)} sub={`${spend.length} expense${spend.length === 1 ? "" : "s"}`} />
          <StatCard label="Paid" value={sum((e) => e.paidPaise)} />
          <StatCard label="Balance due" value={sum((e) => e.balancePaise)} />
          <StatCard label="Received back" value={sum((e) => e.receivedPaise, rows)} />
        </div>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <SearchBox value={f.q} onChange={set("q")} placeholder="Search expenses" />
          <FilterSelect label="Event" all="All events" value={f.event} onChange={set("event")} options={EVENTS_OR_BOTH} />
          <FilterSelect label="Status" all="Any status" value={f.status} onChange={set("status")} options={EXPENSE_STATUSES} />
          <FilterSelect label="Category" all="All categories" value={f.categoryId} onChange={set("categoryId")} options={choices(categories.rows)} />
          <FilterSelect label="Paid by" all="Paid by anyone" value={f.paidBy} onChange={set("paidBy")} options={choices(team.rows)} />
          <DatePicker value={f.from} onChange={set("from")} clearable placeholder="From date" aria-label="From date" />
          <DatePicker value={f.to} onChange={set("to")} min={f.from || undefined} clearable placeholder="To date" aria-label="To date" />
          {JSON.stringify(f) !== JSON.stringify(NO_FILTER) && <Button variant="quiet" onClick={() => setF(NO_FILTER)}>Clear</Button>}
        </div>
        <DataTable rows={rows} rowKey={(e) => e.id} emptyIcon={Wallet} emptyText={q.rows.length ? "No expenses match" : "No expenses yet"}
          sort={sort} onSort={(field) => setSort((s) => ({ field, dir: s.field === field && s.dir === "desc" ? "asc" : "desc" }))}
          columns={[
            { key: "item", header: "Item", cell: (e) => e.kind === "incoming" ? <span className="font-medium">{e.item}</span>
              : <button type="button" className="text-left font-semibold text-ink hover:underline" onClick={() => setEditing({ expense: e })}>{e.item}{e.vendorId && <span className="ml-1.5 text-xs font-normal text-muted">{nameOf(vendors.rows, e.vendorId)}</span>}</button> },
            { key: "cat", header: "Category", cell: (e) => nameOf(categories.rows, e.categoryId) || "—" },
            { key: "event", header: "Event", cell: (e) => labelOf(EVENTS_OR_BOTH, e.event) },
            { key: "by", header: "Paid by", cell: (e) => nameOf(team.rows, e.paidBy) || "—" },
            { key: "date", header: "Date", sortKey: "date", cell: (e) => day(e.date) },
            { key: "total", header: "Total", align: "right", sortKey: "amount", cell: (e) => <span className="num">{e.kind === "incoming" ? `+${inr(e.receivedPaise ?? 0)}` : inr(amount(e))}</span> },
            { key: "paid", header: "Paid", align: "right", cell: (e) => <span className="num">{e.kind === "incoming" ? "—" : inr(e.paidPaise)}</span> },
            { key: "due", header: "To be paid", align: "right", cell: (e) => <span className="num">{e.kind === "incoming" ? "—" : inr(e.balancePaise)}</span> },
            { key: "status", header: "Status", cell: (e) => e.kind === "incoming" ? <Badge variant="good">Received</Badge> : <Badge variant={e.status === "paid" ? "good" : e.status === "partially_paid" ? "warn" : e.status === "booked" ? "solid" : "neutral"}>{labelOf(EXPENSE_STATUSES, e.status)}</Badge> },
          ]} />
      </Loaded>
      {editing && <ExpenseDialog expense={editing.expense} onClose={() => setEditing(undefined)} />}
    </PageLayout>
  );
}
