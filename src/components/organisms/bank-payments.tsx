"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LinkSimple } from "@phosphor-icons/react";
import { api, type Txn, useAct } from "@/lib/api";
import { inr } from "@/lib/money";
import { useLinkedPayments, useLinkedTotals } from "@/lib/wedding-finance";
import { Button } from "../atoms";
import { ListRow, RowList, SectionTitle, Skeleton } from "../molecules";
import { SearchBox } from "./search-box";

const when = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const KEYS = ["wedding-links", "wedding-finance", "dashboard", "copilot"];

function Picker({ taken, onPick }: { taken: string[]; onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const txns = useQuery({ queryKey: ["transactions", "wedding-pick", q], queryFn: () => api<Txn[]>(`/transactions?direction=debit&limit=40&q=${encodeURIComponent(q)}`) });
  const rows = (txns.data ?? []).filter((t) => t.type !== "card_bill_payment" && !taken.includes(t.id));
  return (
    // Enter in the search box must not save the expense around it.
    <div onKeyDown={(e) => { if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault(); }}>
      <SearchBox value={q} onChange={setQ} placeholder="Search payee" className="mb-2" />
      {txns.isLoading ? <Skeleton className="h-24" /> : txns.error ? <p className="text-[13px] text-loss">{txns.error.message}</p> : rows.length === 0 ? <p className="text-[13px] text-muted">No matching payments.</p> : (
        <div className="max-h-56 overflow-y-auto">
          <RowList>
            {rows.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => onPick(t.id)} className="block w-full text-left hover:bg-tint">
                  <ul><ListRow title={t.raw_vendor || t.upi_id || t.note || "Unknown"} subtitle={when(t.received_at ?? t.occurred_at)} trailing={inr(t.amount_paise)} /></ul>
                </button>
              </li>
            ))}
          </RowList>
        </div>
      )}
    </div>
  );
}

/** The bank payments behind a wedding expense, checked against what it says has been paid. */
export function BankPayments({ expenseId, paidPaise }: { expenseId: string; paidPaise: number }) {
  const mine = useLinkedPayments(expenseId), totals = useLinkedTotals(), act = useAct(KEYS);
  const [picking, setPicking] = useState(false);
  const linked = totals.data?.[expenseId] ?? 0, own = mine.data ?? [], others = linked - own.reduce((n, p) => n + p.paise, 0);
  return (
    <div className="mb-4">
      <SectionTitle>Bank payments</SectionTitle>
      {mine.error ? <p className="text-[13px] text-loss">{mine.error.message}</p> : (
        <RowList>
          {own.map((p) => <ListRow key={p.id} title={p.payee} subtitle={when(p.at)} trailing={<span className="flex items-center gap-2">{inr(p.paise)}<Button size="sm" variant="quiet" onClick={() => act(() => api(`/wedding-links/${p.id}`, { method: "DELETE" }), { ok: "Unlinked" })}>Unlink</Button></span>} />)}
          {others > 0 && <ListRow title="Linked from the other person's bank" trailing={inr(others)} />}
        </RowList>
      )}
      {totals.data && (linked > 0 || paidPaise > 0) && (
        <p className={`num mb-2 text-xs ${linked > paidPaise ? "text-loss" : "text-muted"}`}>
          {linked > paidPaise ? `The bank shows ${inr(linked - paidPaise)} more than "paid so far".` : linked === paidPaise ? "Paid so far matches the bank." : `${inr(paidPaise - linked)} of "paid so far" has no linked bank payment.`}
        </p>
      )}
      {picking ? <Picker taken={own.map((p) => p.id)} onPick={(id) => act(() => api(`/wedding-links/${id}`, { method: "PUT", body: { expense_id: expenseId } }), { ok: "Linked", onDone: () => setPicking(false) })} />
        : <Button size="sm" variant="ghost" icon={LinkSimple} onClick={() => setPicking(true)}>Link a payment</Button>}
    </div>
  );
}
