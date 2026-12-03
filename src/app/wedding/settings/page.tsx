"use client";

import { ArrowDown, ArrowUp, Gear } from "@phosphor-icons/react";
import { useState } from "react";
import { Badge, Button } from "@/components/atoms";
import { Card, ListRow, Meter, RowList } from "@/components/molecules";
import { CreateForm, Loaded, RecordDialog, RecordForm } from "@/components/organisms";
import { PageLayout } from "@/components/templates";
import { inr } from "@/lib/money";
import { EVENTS, labelOf, send, SIDES, useCategories, usePlanner, useSave, type Category, type Person, type Settings } from "@/lib/planner";
import type { Field } from "@/lib/planner-form";

const EVENT_FIELDS: Field[] = [
  { name: "coupleNames", label: "Couple names", wide: true, placeholder: "Silpa & Arun" },
  ...EVENTS.flatMap((e): Field[] => [
    { name: `events.${e.value}.date`, label: `${e.label} date`, type: "date" },
    { name: `events.${e.value}.time`, label: `${e.label} time`, type: "time" },
    { name: `events.${e.value}.venue`, label: `${e.label} venue` },
    { name: `events.${e.value}.address`, label: `${e.label} address` },
  ]),
];
const BUDGET: Field[] = [{ name: "totalBudgetPaise", label: "Total budget (₹)", type: "money", wide: true }];
const CATEGORY: Field[] = [{ name: "name", label: "Name", required: true }, { name: "budgetPaise", label: "Budget (₹)", type: "money" }];

function Categories() {
  const q = useCategories(), settings = usePlanner<Settings>("settings"), save = useSave();
  const [editing, setEditing] = useState<Category>();
  const rows = [...q.rows].sort((a, b) => a.order - b.order);
  const allocated = rows.reduce((n, c) => n + c.budgetPaise, 0), total = settings.data?.totalBudgetPaise ?? 0;
  // Both rows are renumbered by position, so duplicate order values can't stick.
  const move = (i: number, d: -1 | 1) => save(() => Promise.all([send(`/categories/${rows[i].id}`, "PATCH", { order: i + d }), send(`/categories/${rows[i + d].id}`, "PATCH", { order: i })]));
  return (
    <Card title="Categories and their budgets">
      <Loaded q={q}>
        {total > 0 && <div className="mb-3"><p className="num mb-1.5 text-xs text-muted">{inr(allocated)} of {inr(total)} allocated{allocated > total ? " · over the total" : ""}</p><Meter ratio={allocated / total} tone={allocated > total ? "bad" : "neutral"} /></div>}
        <CreateForm fields={[{ name: "name", placeholder: "New category", required: true }]}
          onSubmit={(v, reset) => { void save(() => send("/categories", "POST", { name: v.name.trim(), budgetPaise: 0, order: rows.length })).then((ok) => ok && reset()); }} />
        <RowList>
          {rows.map((c, i) => (
            <ListRow key={c.id} title={c.name} subtitle={c.budgetPaise ? inr(c.budgetPaise) : "No budget"} trailing={
              <span className="flex gap-1">
                <Button variant="quiet" size="icon" icon={ArrowUp} aria-label={`Move ${c.name} up`} disabled={i === 0} onClick={() => move(i, -1)} />
                <Button variant="quiet" size="icon" icon={ArrowDown} aria-label={`Move ${c.name} down`} disabled={i === rows.length - 1} onClick={() => move(i, 1)} />
                <Button variant="ghost" size="sm" onClick={() => setEditing(c)}>Edit</Button>
              </span>} />
          ))}
        </RowList>
      </Loaded>
      {editing && <RecordDialog title="Edit category" fields={CATEGORY} initial={editing} onClose={() => setEditing(undefined)}
        onSave={(v) => save(() => send(`/categories/${editing.id}`, "PATCH", v), "Category saved")}
        onDelete={() => save(() => send(`/categories/${editing.id}`, "DELETE"), "Category deleted")} deleteMessage="Categories used by expenses or vendors can't be deleted." />}
    </Card>
  );
}

function People() {
  const q = usePlanner<Person[]>("admin/users"), save = useSave();
  return (
    <Card title="People">
      <p className="mb-3 text-xs text-muted">Who can be picked for “paid by”, “received by” and task assignment.</p>
      <Loaded q={q}>
        <CreateForm fields={[{ name: "name", placeholder: "Name", required: true }, { name: "side", type: "select", placeholder: "Side", required: true, options: SIDES.slice(0, 2) }]}
          onSubmit={(v, reset) => { void save(() => send("/admin/users", "POST", { name: v.name.trim(), side: v.side }), "Person added").then((ok) => ok && reset()); }} />
        <RowList>
          {q.data?.map((p) => (
            <ListRow key={p.id} title={p.name} subtitle={labelOf(SIDES, p.side)} trailing={
              <span className="flex items-center gap-2">
                {!p.active && <Badge variant="bad">Inactive</Badge>}
                <Button variant="ghost" size="sm" onClick={() => save(() => send(`/admin/users/${p.id}`, "PATCH", { active: !p.active }))}>{p.active ? "Deactivate" : "Reactivate"}</Button>
              </span>} />
          ))}
        </RowList>
      </Loaded>
    </Card>
  );
}

export default function PlannerSettings() {
  const q = usePlanner<Settings>("settings"), save = useSave();
  const patch = (v: Record<string, unknown>) => save(() => send("/settings", "PATCH", v), "Saved");
  const download = "inline-flex h-9 items-center rounded-md border border-strong px-4 text-[13px] font-medium text-muted hover:bg-tint";
  return (
    <PageLayout title="Settings" icon={Gear} error={q.error} description="Dates, budget, categories and people">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Couple and events"><Loaded q={q}><RecordForm fields={EVENT_FIELDS} initial={q.data} onSave={patch} saveLabel="Save details" /></Loaded></Card>
        <div className="space-y-4">
          <Card title="Total budget"><Loaded q={q}><RecordForm fields={BUDGET} initial={q.data} onSave={patch} saveLabel="Save budget" /></Loaded></Card>
          <Categories />
          <People />
          <Card title="Export your data">
            <p className="mb-3 text-[13px] text-muted">Expenses, vendors, checklist, guests, hotels and gifts in one file.</p>
            <div className="flex gap-2">
              <a className={download} href="/api/planner/export?format=xlsx" download="wedding-data.xlsx">Excel (.xlsx)</a>
              <a className={download} href="/api/planner/export?format=csv" download="wedding-data.csv">CSV</a>
            </div>
          </Card>
        </div>
      </div>
    </PageLayout>
  );
}
