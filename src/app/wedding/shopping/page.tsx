"use client";

import { Plus, ShoppingBag } from "@phosphor-icons/react";
import { useState } from "react";
import { Badge, Button } from "@/components/atoms";
import { Modal, StatCard } from "@/components/molecules";
import { DataTable, FilterSelect, Loaded, RecordDialog, SearchBox } from "@/components/organisms";
import { PageLayout } from "@/components/templates";
import { inr } from "@/lib/money";
import { EVENTS_OR_BOTH, labelOf, matches, send, SHOPPING_CATEGORIES, SHOPPING_STATUSES, useSave, useShopping, webHref, type ShoppingItem } from "@/lib/planner";
import type { Field } from "@/lib/planner-form";

const FIELDS: Field[] = [
  { name: "name", label: "Item", required: true, wide: true },
  { name: "category", label: "Category", type: "select", options: SHOPPING_CATEGORIES },
  { name: "status", label: "Status", type: "select", options: SHOPPING_STATUSES },
  { name: "estimatedPaise", label: "Estimated price (₹)", type: "money" },
  { name: "actualPaise", label: "Actual price (₹)", type: "money" },
  { name: "forWhom", label: "For whom", placeholder: "Bride" },
  { name: "store", label: "Store" },
  { name: "event", label: "Event", type: "select", options: EVENTS_OR_BOTH },
  { name: "link", label: "Link", placeholder: "https://…" },
  { name: "imageUrl", label: "Image link", placeholder: "https://…", wide: true },
  { name: "notes", label: "Notes", type: "textarea" },
];
const BLANK = { category: "other", status: "to_buy", event: "wedding" };
const NEXT = { to_buy: "ordered", ordered: "bought", bought: "to_buy" } as const;

export default function Shopping() {
  const q = useShopping(), save = useSave();
  const [search, setSearch] = useState(""), [category, setCategory] = useState(""), [status, setStatus] = useState("");
  const [editing, setEditing] = useState<{ item: ShoppingItem | null }>(), [bought, setBought] = useState<ShoppingItem>();
  const rows = q.rows.filter((i) => matches(search, i.name, i.store, i.forWhom) && (!category || i.category === category) && (!status || i.status === status));
  const left = rows.filter((i) => i.status !== "bought"), done = rows.filter((i) => i.status === "bought");
  const mark = (i: ShoppingItem, next: string) => save(() => send(`/shopping/${i.id}`, "PATCH", { status: next }));
  const cycle = (i: ShoppingItem) => (NEXT[i.status] === "bought" && !i.expenseId ? setBought(i) : void mark(i, NEXT[i.status]));
  return (
    <PageLayout title="Shopping" icon={ShoppingBag} error={q.error} description="Outfits, jewellery, gifts and more" action={<Button icon={Plus} onClick={() => setEditing({ item: null })}>Add item</Button>}>
      <Loaded q={q}>
        <div className="mb-4 grid grid-cols-2 gap-4">
          <StatCard label="Still to buy" value={inr(left.reduce((n, i) => n + i.estimatedPaise, 0))} sub={`${left.length} item${left.length === 1 ? "" : "s"}, estimated`} />
          <StatCard label="Bought" value={inr(done.reduce((n, i) => n + (i.actualPaise || i.estimatedPaise), 0))} sub={`${done.length} item${done.length === 1 ? "" : "s"}`} />
        </div>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <SearchBox value={search} onChange={setSearch} placeholder="Search shopping list" />
          <FilterSelect label="Category" all="All categories" value={category} onChange={setCategory} options={SHOPPING_CATEGORIES} />
          <FilterSelect label="Status" all="Any status" value={status} onChange={setStatus} options={SHOPPING_STATUSES} />
        </div>
        <DataTable rows={rows} rowKey={(i) => i.id} emptyIcon={ShoppingBag} emptyText={q.rows.length ? "No items match" : "Nothing on the list yet"}
          columns={[
            { key: "name", header: "Item", cell: (i) => (
              <span className="inline-flex items-center gap-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {i.imageUrl && <img src={i.imageUrl} alt="" loading="lazy" className="size-9 border border-line object-cover" />}
                <button type="button" className="text-left font-semibold text-ink hover:underline" onClick={() => setEditing({ item: i })}>{i.name}</button>
                {i.link && <a href={webHref(i.link)} target="_blank" rel="noopener noreferrer" className="text-xs font-normal underline">Link</a>}
              </span>) },
            { key: "cat", header: "Category", cell: (i) => labelOf(SHOPPING_CATEGORIES, i.category) },
            { key: "for", header: "For", cell: (i) => i.forWhom || "—" },
            { key: "event", header: "Event", cell: (i) => labelOf(EVENTS_OR_BOTH, i.event) },
            { key: "store", header: "Store", cell: (i) => i.store || "—" },
            { key: "est", header: "Estimated", align: "right", cell: (i) => <span className="num">{inr(i.estimatedPaise)}</span> },
            { key: "act", header: "Actual", align: "right", cell: (i) => <span className="num">{inr(i.actualPaise)}</span> },
            { key: "status", header: "Status", cell: (i) => <button type="button" onClick={() => cycle(i)} aria-label={`${i.name}: ${labelOf(SHOPPING_STATUSES, i.status)}. Change status.`}><Badge variant={i.status === "bought" ? "good" : i.status === "ordered" ? "warn" : "neutral"}>{labelOf(SHOPPING_STATUSES, i.status)}</Badge></button> },
          ]} />
      </Loaded>
      {editing && <RecordDialog title={editing.item ? "Edit item" : "Add item"} icon={ShoppingBag} fields={FIELDS} initial={editing.item ?? BLANK} onClose={() => setEditing(undefined)}
        onSave={async (v) => {
          let saved = editing.item;
          const ok = await save(async () => { if (saved) await send(`/shopping/${saved.id}`, "PATCH", v); else saved = await send<ShoppingItem>("/shopping", "POST", v); }, "Item saved");
          if (ok && v.status === "bought" && saved && !saved.expenseId) setBought({ ...saved, ...v } as ShoppingItem);
          return ok;
        }}
        onDelete={editing.item ? () => save(() => send(`/shopping/${editing.item!.id}`, "DELETE"), "Item deleted") : undefined} deleteMessage="A linked expense, if any, is kept." />}
      {bought && (
        <Modal title="Add to expenses?" icon={ShoppingBag} onClose={() => setBought(undefined)}>
          <p>“{bought.name}” is bought. Create a paid expense for it so your budget stays accurate?</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button onClick={async () => { if (await save(() => send(`/shopping/${bought.id}/convert-to-expense`, "POST", {}), "Added to expenses")) setBought(undefined); }}>Add to expenses</Button>
            <Button variant="ghost" onClick={async () => { if (await mark(bought, "bought")) setBought(undefined); }}>Just mark as bought</Button>
          </div>
        </Modal>
      )}
    </PageLayout>
  );
}
