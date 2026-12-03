"use client";

import { Plus, Storefront } from "@phosphor-icons/react";
import { useState } from "react";
import { Badge, Button } from "@/components/atoms";
import { EmptyState, ListRow, Modal, RowList, SectionTitle, StatCard, Tabs } from "@/components/molecules";
import { DataTable, FilterSelect, Loaded, RecordDialog, SearchBox, useDialogs } from "@/components/organisms";
import { PageLayout } from "@/components/templates";
import { inr } from "@/lib/money";
import { choices, EVENTS, EXPENSE_STATUSES, labelOf, matches, nameOf, send, telHref, useCategories, useExpenses, useSave, useVendors, VENDOR_STATUSES, webHref, whatsappHref, type Vendor } from "@/lib/planner";
import type { Field } from "@/lib/planner-form";

const RATINGS = [0, 1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: n ? `${n} / 5` : "Not rated" }));
const BLANK = { events: ["wedding"], status: "considering", rating: 0 };
const events = (v: Vendor) => v.events.map((e) => labelOf(EVENTS, e)).join(", ") || "—";
const Status = ({ v }: { v: Vendor }) => <Badge variant={v.status === "booked" ? "good" : v.status === "shortlisted" ? "warn" : v.status === "rejected" ? "bad" : "neutral"}>{labelOf(VENDOR_STATUSES, v.status)}</Badge>;

function Contacts({ v }: { v: Vendor }) {
  const links = [
    v.phone && ["Call", telHref(v.phone)], (v.whatsapp || v.phone) && ["WhatsApp", whatsappHref(v.whatsapp || v.phone)], v.email && ["Email", `mailto:${v.email}`],
    v.instagram && ["Instagram", /^https?:/i.test(v.instagram) ? v.instagram : `https://instagram.com/${v.instagram.replace(/^@/, "")}`], v.website && ["Website", webHref(v.website)],
  ].filter(Boolean) as [string, string][];
  return <span className="inline-flex flex-wrap gap-3">{links.map(([label, href]) => <a key={label} href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer" className="text-[13px] font-medium text-ink underline">{label}</a>)}</span>;
}

function Detail({ v, onClose, onEdit }: { v: Vendor; onClose: () => void; onEdit: () => void }) {
  const linked = useExpenses().rows.filter((e) => e.vendorId === v.id), save = useSave(), dialogs = useDialogs();
  return (
    <Modal title={v.name} subtitle={v.contactName} icon={Storefront} onClose={onClose} wide>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3"><Status v={v} /><span className="text-xs text-muted">{v.rating ? `${v.rating} / 5` : "Not rated"}</span><Contacts v={v} /></div>
        <div className="grid gap-3 sm:grid-cols-3"><StatCard label="Total" value={inr(v.totalPaise)} /><StatCard label="Paid" value={inr(v.paidPaise)} /><StatCard label="To be paid" value={inr(v.balancePaise)} /></div>
        {v.notes && <p className="whitespace-pre-wrap">{v.notes}</p>}
        <div>
          <SectionTitle>Linked expenses</SectionTitle>
          {linked.length === 0 ? <p className="text-muted">No expenses linked yet. Pick this vendor when adding an expense.</p>
            : <RowList>{linked.map((e) => <ListRow key={e.id} title={e.item} subtitle={`${labelOf(EXPENSE_STATUSES, e.status)} · paid ${inr(e.paidPaise)}`} trailing={inr(e.actualPaise || e.estimatedPaise)} />)}</RowList>}
        </div>
        <div className="flex gap-2 border-t border-line pt-4">
          <Button onClick={onEdit}>Edit</Button>
          <Button variant="ghost" className="ml-auto text-loss" onClick={async () => { if (await dialogs.confirm({ title: `Delete ${v.name}?`, message: "Vendors with linked expenses can't be deleted; unlink them first.", confirmLabel: "Delete", tone: "danger" }) && await save(() => send(`/vendors/${v.id}`, "DELETE"), "Vendor deleted")) onClose(); }}>Delete</Button>
        </div>
      </div>
    </Modal>
  );
}

function VendorDialog({ vendor, onClose }: { vendor: Vendor | null; onClose: () => void }) {
  const categories = useCategories(), save = useSave();
  const fields: Field[] = [
    { name: "name", label: "Vendor name", required: true, wide: true },
    { name: "categoryId", label: "Service / category", type: "select", nullable: true, options: choices(categories.rows) },
    { name: "status", label: "Status", type: "select", options: VENDOR_STATUSES },
    { name: "events", label: "Events", type: "multi", options: EVENTS },
    { name: "rating", label: "Rating", type: "select", options: RATINGS },
    { name: "contactName", label: "Contact person" },
    { name: "phone", label: "Phone", type: "tel" },
    { name: "whatsapp", label: "WhatsApp", type: "tel", hint: "If different from phone" },
    { name: "email", label: "Email", type: "email" },
    { name: "instagram", label: "Instagram", placeholder: "@handle" },
    { name: "website", label: "Website" },
    { name: "notes", label: "Notes", type: "textarea" },
  ];
  return (
    <RecordDialog title={vendor ? "Edit vendor" : "Add vendor"} icon={Storefront} fields={fields} initial={vendor ?? BLANK} onClose={onClose}
      onSave={(v) => { const body = { ...v, rating: Number(v.rating) }; return save(() => (vendor ? send(`/vendors/${vendor.id}`, "PATCH", body) : send("/vendors", "POST", body)), "Vendor saved"); }} />
  );
}

export default function Vendors() {
  const q = useVendors(), categories = useCategories();
  const [view, setView] = useState<"list" | "compare">("list");
  const [search, setSearch] = useState(""), [status, setStatus] = useState(""), [category, setCategory] = useState("");
  const [open, setOpen] = useState<string>(), [editing, setEditing] = useState<{ vendor: Vendor | null }>();
  const rows = q.rows.filter((v) => (!category || v.categoryId === category) && (view === "list" ? matches(search, v.name, v.contactName, v.notes) && (!status || v.status === status) : v.status !== "rejected"));
  const viewing = q.rows.find((v) => v.id === open);
  const compare: [string, (v: Vendor) => React.ReactNode][] = [
    ["Status", (v) => <Status v={v} />], ["Rating", (v) => (v.rating ? `${v.rating} / 5` : "—")], ["Total", (v) => <span className="num">{v.totalPaise ? inr(v.totalPaise) : "—"}</span>],
    ["Events", events], ["Contact", (v) => v.contactName || v.phone || "—"], ["Notes", (v) => <span className="whitespace-pre-wrap text-xs">{v.notes || "—"}</span>],
  ];
  return (
    <PageLayout title="Vendors" icon={Storefront} error={q.error} description="Quotes, contacts and bookings" action={<Button icon={Plus} onClick={() => setEditing({ vendor: null })}>Add vendor</Button>}>
      <Loaded q={q}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Tabs value={view} onChange={setView} items={[{ value: "list", label: "Vendors" }, { value: "compare", label: "Compare" }]} />
          {view === "list" && <><SearchBox value={search} onChange={setSearch} placeholder="Search vendors" /><FilterSelect label="Status" all="Any status" value={status} onChange={setStatus} options={VENDOR_STATUSES} /></>}
          <FilterSelect label="Category" all={view === "list" ? "All categories" : "Choose a category…"} value={category} onChange={setCategory} options={choices(categories.rows)} />
        </div>
        {view === "list" ? (
          <DataTable rows={rows} rowKey={(v) => v.id} emptyIcon={Storefront} emptyText={q.rows.length ? "No vendors match" : "No vendors yet"}
            columns={[
              { key: "name", header: "Vendor", cell: (v) => <button type="button" className="text-left font-semibold text-ink hover:underline" onClick={() => setOpen(v.id)}>{v.name}</button> },
              { key: "cat", header: "Category", cell: (v) => nameOf(categories.rows, v.categoryId) || "—" },
              { key: "events", header: "Events", cell: events },
              { key: "contact", header: "Contact", cell: (v) => <Contacts v={v} /> },
              { key: "total", header: "Total", align: "right", cell: (v) => <span className="num">{inr(v.totalPaise)}</span> },
              { key: "due", header: "To be paid", align: "right", cell: (v) => <span className="num">{inr(v.balancePaise)}</span> },
              { key: "status", header: "Status", cell: (v) => <Status v={v} /> },
            ]} />
        ) : !category || rows.length < 2 ? (
          <EmptyState icon={Storefront}>{category ? "Add at least two vendors in this category to compare them." : "Pick a category to see its vendors side by side."}</EmptyState>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full text-left text-[13px]">
              <thead><tr className="border-b border-line bg-subtle"><th><span className="sr-only">Attribute</span></th>{rows.map((v) => <th key={v.id} scope="col" className="min-w-40 px-4 py-2.5">{v.name}</th>)}</tr></thead>
              <tbody>{compare.map(([label, cell]) => <tr key={label} className="border-b border-line-soft last:border-0"><th scope="row" className="px-4 py-3 font-medium text-muted">{label}</th>{rows.map((v) => <td key={v.id} className="px-4 py-3 align-top">{cell(v)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        )}
      </Loaded>
      {viewing && <Detail v={viewing} onClose={() => setOpen(undefined)} onEdit={() => { setOpen(undefined); setEditing({ vendor: viewing }); }} />}
      {editing && <VendorDialog vendor={editing.vendor} onClose={() => setEditing(undefined)} />}
    </PageLayout>
  );
}
