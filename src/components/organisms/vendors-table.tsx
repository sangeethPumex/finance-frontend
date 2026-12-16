"use client";

import { useState } from "react";
import { Eye, GitMerge, Storefront, Trash } from "@phosphor-icons/react";
import { api, NAME_KEYS, useListCache, useWrite, type Category, type Vendor } from "@/lib/api";
import { Button, CategoryLabel } from "../atoms";
import { InlineError, Tag } from "../molecules";
import { DataTable, type Column, type DataTableProps } from "./data-table";
import { useDialogs } from "./dialogs";
import Link from "next/link";
import { parseLocation } from "@/lib/location";
import { EditDialog } from "./edit-dialog";
import { MergeVendorDialog } from "./merge-vendor-dialog";
import { PayeeTxnsDialog } from "./unmatched-payees";

const patch = (v: Vendor, body: object) => api(`/vendors/${v.id}`, { method: "PATCH", body });

function EditVendor({ v, categories }: { v: Vendor; categories: Category[] }) {
  const save = useWrite((body: object) => patch(v, body), NAME_KEYS);
  const setVendors = useListCache<Vendor>("vendors");
  const place = v.lat != null && v.lng != null ? `${v.lat}, ${v.lng}` : "";
  return (
    <EditDialog
      title={`Edit ${v.name}`}
      pending={save.isPending}
      error={save.error}
      fields={[
        { name: "name", label: "Name", defaultValue: v.name, required: true },
        { name: "category_id", label: "Category", type: "select", placeholder: "None", defaultValue: v.category_id ?? "", options: categories.map((c) => ({ value: c.id, label: c.name })) },
        { name: "aliases", label: "Aliases", defaultValue: (v.aliases ?? []).join(", "), hint: "Comma separated UPI ids or merchant strings" },
        { name: "location", label: "Fixed location", defaultValue: place, placeholder: "12.9716, 77.5946", hint: "Latitude, longitude or a full Google Maps link. Payments with no location of their own appear here on the map. Empty removes it." },
      ]}
      onSave={(f, done) => {
        const aliases = f.aliases.split(",").map((a) => a.trim()).filter(Boolean);
        const spot = parseLocation(f.location);
        if (f.location.trim() && !spot) return "No coordinates found. Short maps.app.goo.gl links: open them and copy the full link.";
        const body = { name: f.name, aliases, ...(f.category_id ? { category_id: f.category_id } : {}), ...(f.location.trim() !== place && { location: spot ?? { lat: null, lng: null } }) };
        setVendors((rows) => rows.map((r) => (r.id === v.id ? { ...r, ...body } : r)));
        save.mutate(body, { onSuccess: done });
      }}
    />
  );
}

function AliasList({ v }: { v: Vendor }) {
  const aliases = v.aliases ?? [];
  if (aliases.length === 0) return <span className="text-muted">—</span>;
  return <span className="flex flex-wrap gap-1.5">{aliases.map((a) => <Tag key={a}>{a}</Tag>)}</span>;
}

function DeleteCell({ v }: { v: Vendor }) {
  const dialogs = useDialogs();
  const del = useWrite(() => api(`/vendors/${v.id}`, { method: "DELETE" }), NAME_KEYS);
  const setVendors = useListCache<Vendor>("vendors");
  return (
    <span className="flex items-center justify-end">
      <Button
        variant="quiet"
        size="icon"
        icon={Trash}
        aria-label={`Delete ${v.name}`}
        loading={del.isPending}
        onClick={async () => { if (!(await dialogs.confirm({ title: "Delete vendor?", message: `${v.name} will be deleted. Its transactions go back to review.`, confirmLabel: "Delete", tone: "danger" }))) return; setVendors((rows) => rows.filter((r) => r.id !== v.id)); del.mutate(undefined); }}
      />
      <InlineError error={del.error} />
    </span>
  );
}

// Always enabled: the dialog lists every vendor, so a search that shows one row can still merge it into one that is hidden.
function MergeCell({ v }: { v: Vendor }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="quiet" size="icon" icon={GitMerge} aria-label={`Merge ${v.name} into another vendor`} title="Merge into another vendor" onClick={() => setOpen(true)} />
      {open && <MergeVendorDialog vendor={v} onClose={() => setOpen(false)} />}
    </>
  );
}

function PaymentsCell({ v }: { v: Vendor }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="quiet" size="icon" icon={Eye} aria-label={`See payments of ${v.name}`} title="See payments" onClick={() => setOpen(true)} />
      {open && <PayeeTxnsDialog title={v.name} filter={{ vendor_id: v.id }} onClose={() => setOpen(false)} />}
    </>
  );
}

export function VendorsTable({ vendors, categories, loading, emptyText, sort, onSort }: {
  vendors: Vendor[]; total: number; categories: Category[]; loading?: boolean; emptyText?: string; sort?: DataTableProps<Vendor>["sort"]; onSort?: (field: string) => void;
}) {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const columns: Column<Vendor>[] = [
    { key: "name", header: "Vendor", sortKey: "name", cell: (v) => <Link href={`/vendors/${v.id}`} className="font-medium text-ink hover:underline">{v.name}</Link> },
    { key: "category", header: "Category", cell: (v) => { const c = v.category_id ? byId.get(v.category_id) : undefined; return <span className="text-muted">{c ? <CategoryLabel name={c.name} icon={c.icon} /> : "—"}</span>; } },
    { key: "aliases", header: "Aliases", cell: (v) => <AliasList v={v} /> },
    { key: "actions", header: "", align: "right", cell: (v) => <span className="flex items-center justify-end gap-1"><PaymentsCell v={v} /><EditVendor v={v} categories={categories} /><MergeCell v={v} /><DeleteCell v={v} /></span> },
  ];
  return <DataTable columns={columns} rows={vendors} rowKey={(v) => v.id} loading={loading} sort={sort} onSort={onSort} emptyIcon={Storefront} emptyText={emptyText ?? "No vendors yet. Save one from a transaction that needs review."} />;
}
