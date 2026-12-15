"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Eye, GitMerge, LinkSimple, Question, Receipt } from "@phosphor-icons/react";
import { api, NAME_KEYS, useAccounts, useCards, useCategories, useTransactionsPage, useUnmatched, useVendors, useWrite, type LinkResult, type PayeeCluster, type TxnFilter, type VendorDuplicate } from "@/lib/api";
import { inr } from "@/lib/money";
import { shortDate } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { Badge, Button, Input, Select } from "../atoms";
import { FormField, InlineError, Modal, Tabs } from "../molecules";
import { DataTable, type Column } from "./data-table";
import { Pager } from "./pager";
import { SearchBox } from "./search-box";
import { TransactionsTable } from "./transactions-table";

const FLAG: Record<PayeeCluster["flags"][number], { label: string; hint: string }> = {
  no_name: { label: "No name", hint: "The bank printed no payee. These are different people: open them and fix each from Transactions" },
  short: { label: "Too short", hint: "Linking works, but the name is too short to keep as an alias for later payments" },
  unreadable: { label: "Unreadable", hint: "A masked account or a bare number: open the payments to see who it was" },
};
const WHY = { same: "same name", prefix: "name cut short", typo: "one letter off", upi: "same UPI id" } as const;

/** Every payment of one payee (vendor_keys) or one vendor (vendor_id), paged on the server. */
export function PayeeTxnsDialog({ title, filter, onClose }: { title: string; filter: TxnFilter; onClose: () => void }) {
  const [page, setPage] = useState(1), [size, setSize] = useState(25);
  const q = useTransactionsPage(filter, page, size);
  const accounts = useAccounts(), cards = useCards(), cats = useCategories();
  const { items = [], pages = 1, total = 0 } = q.data ?? {};
  return (
    <Modal title={title} subtitle={q.data ? `${total} payment${total === 1 ? "" : "s"}` : "Loading…"} icon={Receipt} onClose={onClose} wide>
      <InlineError error={q.error} />
      <TransactionsTable txns={items} accounts={accounts.data ?? []} cards={cards.data ?? []} categories={cats.data ?? []} loading={q.isLoading} emptyText="No payments left here" />
      <Pager page={page} pages={pages} total={total} limit={size} onPage={setPage} onLimit={(n) => { setSize(n); setPage(1); }} />
    </Modal>
  );
}

/** Puts the payments of one or more payees on a vendor that exists, or on a new one named here. */
function LinkDialog({ clusters, onClose, onDone }: { clusters: PayeeCluster[]; onClose: () => void; onDone: () => void }) {
  const vendors = useVendors().data ?? [], cats = useCategories().data ?? [];
  const suggested = clusters.find((c) => c.suggest)?.suggest;
  const [mode, setMode] = useState<"existing" | "new">(suggested ? "existing" : "new");
  const [vendorId, setVendorId] = useState(suggested?.vendor_id ?? "");
  const [name, setName] = useState(clusters[0]?.name ?? ""), [cat, setCat] = useState("");
  const count = clusters.reduce((n, c) => n + c.count, 0);
  const link = useWrite((body: object) => api<LinkResult>("/vendors/link", { method: "POST", body }), NAME_KEYS);
  const target = mode === "existing" ? vendors.find((v) => v.id === vendorId)?.name : name.trim();
  return (
    <Modal title={clusters.length === 1 ? `Link ${clusters[0].name || "payee"}` : `Link ${clusters.length} payees`} subtitle={`${count} payment${count === 1 ? "" : "s"} move to the vendor you pick`} icon={LinkSimple} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        if (!target) return;
        const body = { keys: clusters.flatMap((c) => c.keys), ...(mode === "existing" ? { vendor_id: vendorId } : { name: name.trim(), category_id: cat || undefined }) };
        link.mutate(body, {
          onSuccess: (res) => {
            const r = res as LinkResult; // useWrite does not carry the reply's type
            toast.success(`${r.linked} payment${r.linked === 1 ? "" : "s"} linked to ${target}`, { description: r.taken.length ? `Not kept as aliases, another vendor has them: ${r.taken.join(", ")}` : undefined });
            onDone();
          },
        });
      }}>
        <Tabs value={mode} onChange={setMode} items={[{ value: "existing", label: "Existing vendor" }, { value: "new", label: "New vendor" }]} />
        {mode === "existing" ? (
          <FormField label="Vendor" hint={suggested ? `Suggested: ${suggested.name} (${WHY[suggested.why]})` : undefined}>
            <Select searchable aria-label="Vendor" value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
              <option value="">Pick a vendor…</option>
              {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </Select>
          </FormField>
        ) : (
          <>
            <FormField label="Name" hint="A vendor already called this is reused"><Input value={name} onChange={(e) => setName(e.target.value)} required /></FormField>
            <FormField label="Category">
              <Select aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)}>
                <option value="">No category</option>
                {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </FormField>
          </>
        )}
        <p className="text-[12px] text-muted">The spellings and UPI ids below are kept as aliases, so later payments from this payee land on the vendor by themselves.</p>
        <div className="flex flex-wrap gap-1.5">{clusters.flatMap((c) => [...(c.names ?? []), ...(c.upis ?? [])]).filter(Boolean).slice(0, 30).map((n, i) => <Badge key={`${n}${i}`} variant="outline">{n}</Badge>)}</div>
        <InlineError error={link.error} />
        <div className="border-t border-line pt-4"><Button type="submit" loading={link.isPending} disabled={!target}>Link {count} payment{count === 1 ? "" : "s"}</Button></div>
      </form>
    </Modal>
  );
}

function Duplicates({ items }: { items: VendorDuplicate[] }) {
  const merge = useWrite(({ from, into }: { from: string; into: string }) => api(`/vendors/${from}/merge`, { method: "POST", body: { into } }), NAME_KEYS);
  if (!items.length) return null;
  return (
    <section className="mb-6 rounded-lg border border-warn/30 bg-warn-bg px-4 py-3">
      <h3 className="flex items-center gap-2 text-[13px] font-semibold"><GitMerge size={15} /> Vendors that look like one payee</h3>
      <p className="text-[12px] text-muted">Merging keeps the one you pick: the other&apos;s payments and names move onto it.</p>
      <ul className="mt-2 divide-y divide-line-soft text-[13px]">
        {items.map((d) => (
          <li key={`${d.a_id}${d.b_id}`} className="flex flex-wrap items-center gap-2 py-2">
            <span className="min-w-0 flex-1"><b className="font-medium">{d.a_name}</b> <span className="text-muted">and</span> <b className="font-medium">{d.b_name}</b> <span className="text-[12px] text-muted">· {WHY[d.why as keyof typeof WHY] ?? d.why}</span></span>
            <Button size="sm" variant="ghost" disabled={merge.isPending} onClick={() => merge.mutate({ from: d.b_id, into: d.a_id }, { onSuccess: () => toast.success(`Merged into ${d.a_name}`) })}>Keep {d.a_name}</Button>
            <Button size="sm" variant="ghost" disabled={merge.isPending} onClick={() => merge.mutate({ from: d.a_id, into: d.b_id }, { onSuccess: () => toast.success(`Merged into ${d.b_name}`) })}>Keep {d.b_name}</Button>
          </li>
        ))}
      </ul>
      <InlineError error={merge.error} />
    </section>
  );
}

type Show = "all" | "suggested" | "flagged";
const id = (c: PayeeCluster) => c.keys.join(",") || "(blank)";

/** Payees with no vendor, biggest spend first, with what is odd about each and the vendor each most likely is. */
export function UnmatchedPayees() {
  const q = useUnmatched();
  const [text, setText] = useState(""), [show, setShow] = useState<Show>("all");
  const [picked, setPicked] = useState<string[]>([]), [linking, setLinking] = useState<PayeeCluster[]>(), [viewing, setViewing] = useState<PayeeCluster>();
  const [page, setPage] = useState(1), [size, setSize] = useState(25);
  const all = useMemo(() => q.data?.clusters ?? [], [q.data]);
  // Drop picks that a link (here or in another tab) has already resolved.
  useEffect(() => setPicked((p) => p.filter((k) => all.some((c) => id(c) === k))), [all]);
  const t = text.trim().toLowerCase();
  const rows = all.filter((c) => (show === "all" || (show === "suggested" ? !!c.suggest : c.flags.length > 0))
    && (!t || [c.name, ...(c.names ?? []), ...(c.upis ?? [])].some((n) => n.toLowerCase().includes(t))));
  const pages = Math.max(1, Math.ceil(rows.length / size)), shown = rows.slice((page - 1) * size, page * size);
  const pickedRows = all.filter((c) => picked.includes(id(c)));
  const totalPaise = all.reduce((n, c) => n + c.paise, 0), totalCount = all.reduce((n, c) => n + c.count, 0);
  const toggle = (c: PayeeCluster) => setPicked((p) => (p.includes(id(c)) ? p.filter((k) => k !== id(c)) : [...p, id(c)]));

  const columns: Column<PayeeCluster>[] = [
    {
      key: "payee", header: "Payee", cell: (c) => {
        const blank = c.flags.includes("no_name"), others = [...(c.names ?? []), ...(c.upis ?? [])].filter((n) => n && n !== c.name);
        return (
          <div className="flex min-w-0 items-start gap-3">
            <input type="checkbox" className="mt-1 size-4 shrink-0 accent-[var(--color-ink)]" aria-label={`Pick ${c.name || "payments with no name"}`} disabled={blank} checked={picked.includes(id(c))} onChange={() => toggle(c)} />
            <div className="min-w-0">
              <button type="button" onClick={() => setViewing(c)} className="truncate text-left font-medium hover:underline">{c.name || "No payee name"}</button>
              <div className="mt-1 flex flex-wrap gap-1">
                {c.flags.map((f) => <Badge key={f} variant="warn" title={FLAG[f].hint}><Question size={11} />{FLAG[f].label}</Badge>)}
                {others.slice(0, 4).map((n) => <Badge key={n} variant="outline" className="max-w-[220px] truncate">{n}</Badge>)}
                {others.length > 4 && <Badge variant="outline">+{others.length - 4}</Badge>}
              </div>
            </div>
          </div>
        );
      },
    },
    { key: "count", header: "Payments", align: "right", cell: (c) => <span className="num">{c.count}</span> },
    { key: "paise", header: "Total", align: "right", cell: (c) => <span className="num font-medium">{inr(c.paise)}</span> },
    { key: "last", header: "Last", align: "right", cell: (c) => <span className="text-muted">{shortDate(c.last)}</span> },
    {
      key: "suggest", header: "Likely vendor", cell: (c) => c.suggest
        ? <Button size="sm" variant="ghost" icon={LinkSimple} title={`Link to ${c.suggest.name}: ${WHY[c.suggest.why]}`} onClick={() => setLinking([c])}>{c.suggest.name}</Button>
        : <span className="text-muted">—</span>,
    },
    {
      key: "actions", header: "", align: "right", cell: (c) => (
        <span className="flex items-center justify-end gap-1">
          <Button variant="quiet" size="icon" icon={Eye} aria-label={`See payments of ${c.name || "no name"}`} onClick={() => setViewing(c)} />
          {!c.flags.includes("no_name") && <Button variant="quiet" size="icon" icon={LinkSimple} aria-label={`Link ${c.name} to a vendor`} onClick={() => setLinking([c])} />}
        </span>
      ),
    },
  ];

  return (
    <div>
      <Duplicates items={q.data?.duplicates ?? []} />
      <InlineError error={q.error} />
      {q.data && <p className="mb-3 text-[13px] text-sub"><b className="num font-semibold text-ink">{totalCount}</b> payment{totalCount === 1 ? "" : "s"} worth <b className="num font-semibold text-ink">{inr(totalPaise)}</b> have no vendor, from {all.length} payee{all.length === 1 ? "" : "s"}. Spellings of one payee are grouped.</p>}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={text} onChange={(v) => { setText(v); setPage(1); }} placeholder="Search payee, spelling or UPI id" />
        <Tabs<Show> value={show} onChange={(v) => { setShow(v); setPage(1); }} items={[{ value: "all", label: "All" }, { value: "suggested", label: "Has a match" }, { value: "flagged", label: "Odd names" }]} />
        <span className={cn("ml-auto flex items-center gap-2", !picked.length && "invisible")}>
          <span className="text-[12px] text-muted">{picked.length} picked</span>
          <Button size="sm" variant="ghost" onClick={() => setPicked([])}>Clear</Button>
          <Button size="sm" icon={LinkSimple} onClick={() => setLinking(pickedRows)}>Link to one vendor</Button>
        </span>
      </div>
      <DataTable columns={columns} rows={shown} rowKey={id} loading={q.isLoading} emptyIcon={LinkSimple} emptyText={all.length ? "No payee matches" : "Every payment has a vendor"} />
      <Pager page={page} pages={pages} total={rows.length} limit={size} onPage={setPage} onLimit={(n) => { setSize(n); setPage(1); }} />
      {linking && <LinkDialog clusters={linking} onClose={() => setLinking(undefined)} onDone={() => { setLinking(undefined); setPicked([]); }} />}
      {viewing && <PayeeTxnsDialog title={viewing.name || "Payments with no payee name"} filter={{ vendor_keys: viewing.keys.map((k) => k || "-").join(",") }} onClose={() => setViewing(undefined)} />}
    </div>
  );
}
