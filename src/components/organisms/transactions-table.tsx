"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowsLeftRight, ArrowUpRight, ArrowUUpLeft, CalendarCheck, CreditCard, HandCoins, MapPin, Money, PencilSimple, SplitHorizontal, Trash, type Icon } from "@phosphor-icons/react";
import { api, TXN_KEYS, useAct, useTxnCache, useCopilot, useVendors, useWrite, type Account, type Card, type Category, type Txn } from "@/lib/api";
import { shortDateTime } from "@/lib/dates";
import { inr } from "@/lib/money";
import { cn } from "@/lib/cn";
import { hasLocation, isDebit, signed, sourceLabel, vendorLabel } from "@/lib/txn";
import { Button, CategoryLabel, Select } from "../atoms";
import { useDialogs } from "./dialogs";
import { OwedDialog } from "./owed-dialog";
import { TransactionDialog } from "./transaction-dialog";
import { SplitDialog } from "./split-dialog";
import { InlineError } from "../molecules";
import { DataTable, type Column, type DataTableProps } from "./data-table";

const TYPE_ICON: Record<string, Icon> = { atm: Money, emi: CalendarCheck, card_bill_payment: CreditCard, refund: ArrowUUpLeft };

/** Round badge: red up-arrow for money out, green down-arrow for money in; special types get their own glyph. */
function DirectionBadge({ t }: { t: Txn }) {
  const debit = isDebit(t);
  const Glyph = TYPE_ICON[t.type] ?? (debit === false ? ArrowDownLeft : debit ? ArrowUpRight : ArrowsLeftRight);
  const tone = debit === false ? "bg-gain-bg text-gain" : debit ? "bg-loss-bg text-loss" : "bg-tint text-muted";
  return <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", tone)}><Glyph size={16} weight="bold" /></span>;
}

/** Files an unknown-vendor transaction: creates a vendor with this payee as its alias. */
function ReviewCell({ t, categories }: { t: Txn; categories: Category[] }) {
  const [cat, setCat] = useState(t.suggested_category_id ?? "");
  const setTxn = useTxnCache();
  const alias = (t.upi_id || t.raw_vendor || "").toLowerCase();
  // No payee (e.g. a bare bank credit): a vendor with an empty alias would never match, so file this one transaction instead.
  const save = useWrite(() => alias
    ? api("/vendors", { method: "POST", body: { name: vendorLabel(t), category_id: cat, aliases: [alias] } })
    : api(`/transactions/${t.id}`, { method: "PATCH", body: { category_id: cat } }), ["vendors", ...TXN_KEYS]);
  return (
    <span className="flex items-center gap-1.5">
      <Select size="sm" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">
        <option value="">Category…</option>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </Select>
      <Button size="sm" disabled={!cat} loading={save.isPending} onClick={() => { setTxn(t.id, { category_id: cat, needs_review: false }); save.mutate(undefined); }}>Save</Button>
      <InlineError error={save.error} />
    </span>
  );
}

const CARD_PAYMENTS = "Credit card payments";

/**
 * Category of one transaction. Dropdowns show only while a choice is missing (no category, or a card payment without its card) or while
 * editing; once settled it reads as text with a pencil. Under "Credit card payments" money going out also names the card it paid.
 */
function CategoryCell({ t, categories, cards, onSplit }: { t: Txn; categories: Category[]; cards: Card[]; onSplit: () => void }) {
  const [editing, setEditing] = useState(false);
  const setTxn = useTxnCache();
  const patch = useWrite((body: { category_id?: string; paid_card_id?: string }) => api(`/transactions/${t.id}`, { method: "PATCH", body }), TXN_KEYS);
  const cat = categories.find((c) => c.id === t.category_id);
  const needsCard = cat?.name === CARD_PAYMENTS && isDebit(t) !== false;
  const card = cards.find((c) => c.id === t.paid_card_id);
  if (t.splits?.length) {
    const parts = t.splits.map((s) => categories.find((c) => c.id === s.category_id));
    return <button type="button" title="Edit split" onClick={onSplit} className="flex flex-wrap items-center gap-x-1.5 text-left text-muted hover:text-ink">Split: {parts.map((c, i) => <span key={i} className="inline-flex items-center gap-1.5">{i > 0 && "+"}{c ? <CategoryLabel name={c.name} icon={c.icon} /> : "?"}</span>)}</button>;
  }
  const pickCategory = !cat || editing, pickCard = needsCard && (!card || editing);
  const done = () => setEditing(false);

  if (!pickCategory && !pickCard) {
    return (
      <span className="flex items-center gap-1.5 text-muted">
        {cat && <CategoryLabel name={cat.name} icon={cat.icon} />}{needsCard && card && <> → <span className="font-medium text-ink"><Link href={`/cards?card=${card.id}`} title="Open this card" className="underline-offset-2 hover:underline">{card.name}{card.last4 && ` ••${card.last4}`}</Link></span></>}
        <button type="button" aria-label="Change category" onClick={() => setEditing(true)} className="text-muted hover:text-ink"><PencilSimple size={13} /></button>
      </span>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {pickCategory && (
        <Select size="sm" value={t.category_id ?? ""} disabled={patch.isPending} aria-label="Category"
          onChange={(e) => { if (!e.target.value) return; setTxn(t.id, { category_id: e.target.value }); patch.mutate({ category_id: e.target.value }, { onSuccess: () => categories.find((c) => c.id === e.target.value)?.name !== CARD_PAYMENTS && done() }); }}>
          {!t.category_id && <option value="">Category…</option>}
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      )}
      {pickCard && (
        <Select size="sm" value={t.paid_card_id ?? ""} disabled={patch.isPending} aria-label="Card paid" onChange={(e) => { if (!e.target.value) return; setTxn(t.id, { paid_card_id: e.target.value }); patch.mutate({ paid_card_id: e.target.value }, { onSuccess: done }); }}>
          <option value="">Which card?</option>
          {cards.map((c) => <option key={c.id} value={c.id}>{c.name}{c.last4 && ` ••${c.last4}`}</option>)}
        </Select>
      )}
      {editing && <button type="button" onClick={done} className="text-[11px] text-muted hover:text-ink">Cancel</button>}
      <InlineError error={patch.error} />
    </span>
  );
}

export type TransactionsTableProps = {
  txns: Txn[];
  accounts: Account[];
  cards: Card[];
  categories: Category[];
  loading?: boolean;
  emptyText?: string;
  sort?: DataTableProps<Txn>["sort"];
  onSort?: (field: string) => void;
  /** Opens the details of a transaction: a click on its row or on its payee. */
  onOpen?: (t: Txn) => void;
};

export function TransactionsTable({ txns, accounts, cards, categories, loading, emptyText = "No transactions yet", sort, onSort, onOpen }: TransactionsTableProps) {
  const [owing, setOwing] = useState<Txn | null>(null);
  const [editing, setEditing] = useState<Txn | null>(null);
  const dialogs = useDialogs();
  const [splitting, setSplitting] = useState<Txn | null>(null);
  const burn = useCopilot().data?.runway.burnDailyPaise ?? 0;
  const vendors = useVendors().data;
  const names = useMemo(() => new Map((vendors ?? []).map((v) => [v.id, v.name])), [vendors]);
  // A saved vendor's name beats the raw UPI id / SMS text.
  const nameOf = (t: Txn) => (t.vendor_id && names.get(t.vendor_id)) || vendorLabel(t);
  const act = useAct(TXN_KEYS);
  const remove = async (t: Txn) => (await dialogs.confirm({ title: "Delete transaction?", message: `The ${inr(t.amount_paise)} payment to ${nameOf(t)} and its original message will be deleted for good.`, confirmLabel: "Delete", tone: "danger" })) && act(() => api(`/transactions/${t.id}`, { method: "DELETE" }), { ok: "Transaction deleted" });
  const columns: Column<Txn>[] = [
    { key: "date", header: "Date", sortKey: "date", cell: (t) => <span className="whitespace-nowrap text-muted">{shortDateTime(t.received_at ?? t.occurred_at)}</span> },
    {
      key: "vendor",
      header: "Vendor",
      sortKey: "vendor",
      cell: (t) => (
        <span className="flex items-center gap-3">
          <DirectionBadge t={t} />
          {onOpen ? <button type="button" onClick={() => onOpen(t)} className="text-left font-medium text-ink hover:underline">{nameOf(t)}</button> : <span className="font-medium text-ink">{nameOf(t)}</span>}
          {hasLocation(t) && <MapPin size={14} weight="fill" aria-label="Has a location" className="shrink-0 text-info"><title>Has a location</title></MapPin>}
        </span>
      ),
    },
    {
      key: "category",
      header: "Category",
      cell: (t) => t.needs_review
        ? <ReviewCell t={t} categories={categories} />
        : <CategoryCell t={t} categories={categories} cards={cards} onSplit={() => setSplitting(t)} />,
    },
    { key: "account", header: "Account", cell: (t) => <span className="text-muted">{sourceLabel(t, accounts, cards)}</span> },
    { key: "amount", header: "Amount", sortKey: "amount", align: "right", cell: (t) => <span title={isDebit(t) && burn > 0 ? `${inr(t.amount_paise)} = ${(t.amount_paise / burn).toFixed(1)} days of runway` : undefined} className={cn("num font-medium", isDebit(t) === false ? "text-gain" : isDebit(t) ? "text-loss" : "text-sub")}>{signed(t) > 0 ? "+" : ""}{inr(signed(t))}</span> },
    {
      key: "owed",
      header: "",
      cell: (t) => t.owed_paise
        ? <button type="button" onClick={() => setOwing(t)} className="whitespace-nowrap text-[12px] font-medium text-warn hover:underline">{t.owed_from} owes {inr(t.owed_paise - (t.repaid_paise ?? 0))}</button>
        : isDebit(t) ? (
          <span className="flex items-center gap-2.5">
            <button type="button" aria-label="Split across categories" title="Split across categories" onClick={() => setSplitting(t)} className={cn("hover:text-ink", t.splits?.length ? "text-ink" : "text-muted")}><SplitHorizontal size={16} /></button>
            {!t.splits?.length && <button type="button" aria-label="Mark as paid for someone" title="Paid for someone? Track what they owe you" onClick={() => setOwing(t)} className="text-muted hover:text-ink"><HandCoins size={16} /></button>}
          </span>
        ) : null,
    },
    {
      key: "actions",
      header: "",
      cell: (t) => (
        <span className="flex items-center gap-2.5">
          <button type="button" aria-label="Edit transaction" title="Edit amount, date, account or payee" onClick={() => setEditing(t)} className="text-muted hover:text-ink"><PencilSimple size={16} /></button>
          <button type="button" aria-label="Delete transaction" title="Delete (e.g. a duplicate)" onClick={() => remove(t)} className="text-muted hover:text-loss"><Trash size={16} /></button>
        </span>
      ),
    },
  ];
  return (
    <>
      <DataTable columns={columns} rows={txns} rowKey={(t) => t.id} loading={loading} sort={sort} onSort={onSort} onRowClick={onOpen} emptyIcon={ArrowsLeftRight} emptyText={emptyText} />
      {editing && <TransactionDialog key={editing.id} txn={editing} onClose={() => setEditing(null)} />}
      {owing && <OwedDialog key={owing.id} txn={owing} onClose={() => setOwing(null)} />}
      {splitting && <SplitDialog key={splitting.id} txn={splitting} onClose={() => setSplitting(null)} />}
    </>
  );
}
