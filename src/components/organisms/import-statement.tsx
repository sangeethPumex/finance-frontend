"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { UploadSimple, Warning } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Button, Input, Select } from "../atoms";
import { FormField, InlineError, Modal } from "../molecules";
import { importStatements, useVendors, useWrite, type Account, type StatementEdit } from "@/lib/api";
import { bankName } from "@/lib/banks";
import { inr } from "@/lib/money";

/** The banks whose statement layouts the backend reads. */
export const canImportStatement = (bank: string) => /hdfc|kotak|union|federal/i.test(bank);

/** Upload statements for one account: check them first, then add what is missing. */
export function ImportStatement({ a }: { a: Account }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" icon={UploadSimple} onClick={() => setOpen(true)}>Import statement</Button>
      {open && <ImportDialog accounts={[a]} onClose={() => setOpen(false)} />}
    </>
  );
}

/** The same import from the Accounts page: pick which bank account the statement belongs to inside the dialog. */
export function ImportStatementButton({ accounts, variant }: { accounts: Account[]; variant?: "solid" | "ghost" }) {
  const [open, setOpen] = useState(false);
  const readable = accounts.filter((a) => canImportStatement(a.bank));
  return (
    <>
      <Button variant={variant} icon={UploadSimple} disabled={!readable.length} title={readable.length ? undefined : "No account here is at a bank whose statements can be read"} onClick={() => setOpen(true)}>Import statement</Button>
      {open && <ImportDialog accounts={readable} onClose={() => setOpen(false)} />}
    </>
  );
}

function ImportDialog({ accounts, onClose }: { accounts: Account[]; onClose: () => void }) {
  const [id, setId] = useState(accounts[0].id);
  const a = accounts.find((x) => x.id === id) ?? accounts[0];
  const [files, setFiles] = useState<File[]>([]);
  const [password, setPassword] = useState("");
  // Corrections to the previewed rows, by row id. They are sent only when saving.
  const vendors = useVendors().data ?? [];
  const [edits, setEdits] = useState<Record<string, StatementEdit>>({});
  const change = (id: string, e: StatementEdit) => setEdits((all) => ({ ...all, [id]: { ...all[id], ...e } }));
  const preview = useMutation({ mutationFn: () => importStatements(id, files, password, false) });
  const save = useWrite(async () => {
    const r = await importStatements(id, files, password, true, edits);
    toast.success(`${r.add.length} transaction${r.add.length === 1 ? "" : "s"} added`);
    onClose();
  });
  const report = preview.data;
  const failed = report?.files.some((f) => f.error);
  const busy = preview.isPending || save.isPending;
  // A change of input makes the shown check stale.
  const reset = () => { preview.reset(); save.reset(); setEdits({}); };
  const kept = report ? report.add.filter((r) => !edits[r.id]?.skip).length : 0;

  return (
    <Modal title="Import statement" subtitle={a.name} icon={UploadSimple} onClose={onClose} wide>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); preview.mutate(); }}>
        {accounts.length > 1 && (
          <FormField label="Bank account" hint="The statement is added to this account only">
            <Select value={id} disabled={busy} onChange={(e) => { setId(e.target.value); reset(); }}>
              {accounts.map((x) => <option key={x.id} value={x.id}>{x.name} · {bankName(x.bank)} ····{x.last4}</option>)}
            </Select>
          </FormField>
        )}
        <FormField label="Statements" hint="PDF or text, up to 12 files of 10 MB each">
          <Input type="file" multiple required disabled={busy} accept=".pdf,.txt,application/pdf,text/plain" onChange={(e) => { setFiles([...(e.target.files ?? [])]); reset(); }} />
        </FormField>
        <FormField label="PDF password" hint="Only if the PDF asks for one. It is not saved.">
          <Input type="password" autoComplete="off" value={password} disabled={busy} onChange={(e) => { setPassword(e.target.value); reset(); }} />
        </FormField>
        <Button type="submit" variant={report ? "ghost" : "solid"} loading={preview.isPending} disabled={!files.length || save.isPending}>Check statement</Button>
      </form>
      <div className="mt-3 empty:hidden"><InlineError error={preview.error ?? save.error} /></div>

      {report && (
        <div className="mt-5 space-y-4 text-[13px]">
          <ul className="divide-y divide-line-soft">
            {report.files.map((f, i) => (
              <li key={i} className="py-2">
                <p className="font-medium break-all">{f.name}</p>
                {f.error ? <InlineError error={f.error} /> : <p className="text-muted">{f.format} · {f.rows} rows · out {inr(f.debit_paise)} · in {inr(f.credit_paise)}</p>}
                {f.warning && <p className="mt-1 flex items-center gap-1.5 text-warn"><Warning size={14} weight="bold" />{f.warning}</p>}
              </li>
            ))}
          </ul>
          <p><span className="font-semibold">{report.add.length} to add</span>, {report.already_there} already recorded.{report.before_opening > 0 && ` ${report.before_opening} dated before the opening balance will not change the balance.`}</p>
          {report.all.length > 0 && (
            <>
              <p className="text-muted">
                Every row of the statement. <span className="rounded-sm bg-gain-bg px-1.5 py-0.5 text-gain">Green</span> rows are already in your ledger. For the others, fix anything read wrong, pick the vendor where it says <span className="text-warn">pick vendor</span>, or untick a row to leave it out.
              </p>
              <ul className="max-h-[50dvh] divide-y divide-line-soft overflow-y-auto border border-line">
                {report.all.map((r) => {
                  if (r.exists) {
                    return (
                      <li key={r.id} className="flex items-center justify-between gap-3 bg-gain-bg px-3 py-2" title={r.narration}>
                        <span className="min-w-0"><span className="block truncate font-medium">{r.name || r.narration}</span><span className="text-[12px] text-gain">{r.date} · {r.type.replaceAll("_", " ")} · already recorded</span></span>
                        <span className="num shrink-0 font-semibold">{r.direction === "credit" ? "+" : "−"}{inr(r.paise)}</span>
                      </li>
                    );
                  }
                  const e = edits[r.id] ?? {};
                  const skipped = !!e.skip;
                  const vendor = e.vendor_id ?? r.vendor_id ?? "";
                  const doubt = !vendor && (e.type ?? r.type) !== "transfer";
                  return (
                    <li key={r.id} className={`space-y-2 px-3 py-2.5 ${skipped ? "opacity-50" : ""}`} title={r.narration}>
                      <div className="flex items-center gap-2">
                        <input type="checkbox" aria-label="Include this row" className="size-4 shrink-0 accent-current" checked={!skipped} onChange={(ev) => change(r.id, { skip: !ev.target.checked })} />
                        <Input size="sm" aria-label="Name" defaultValue={r.name || r.narration} disabled={skipped} onChange={(ev) => change(r.id, { name: ev.target.value })} />
                        <Input size="sm" aria-label="Amount in rupees" inputMode="decimal" className="num w-28 shrink-0 text-right" defaultValue={(r.paise / 100).toFixed(2)} disabled={skipped}
                          onChange={(ev) => { const v = Math.round(parseFloat(ev.target.value.replaceAll(",", "")) * 100); if (v > 0) change(r.id, { paise: v }); }} />
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pl-6">
                        <Input size="sm" type="date" aria-label="Date" className="w-40" defaultValue={r.date} disabled={skipped} onChange={(ev) => ev.target.value && change(r.id, { date: ev.target.value })} />
                        <Select size="sm" aria-label="Type" defaultValue={r.type} disabled={skipped} onChange={(ev) => change(r.id, { type: ev.target.value })}>
                          {["expense", "income", "transfer", "refund", "atm", "emi", "card_bill_payment"].map((t) => <option key={t} value={t}>{t.replaceAll("_", " ")}</option>)}
                        </Select>
                        <Select size="sm" aria-label="Direction" defaultValue={r.direction} disabled={skipped} onChange={(ev) => change(r.id, { direction: ev.target.value as "debit" | "credit" })}>
                          <option value="debit">Money out</option><option value="credit">Money in</option>
                        </Select>
                        <Select size="sm" searchable aria-label="Vendor" value={vendor} disabled={skipped} invalid={doubt && !skipped} onChange={(ev) => change(r.id, { vendor_id: ev.target.value })}>
                          <option value="">{doubt ? "Pick vendor…" : "No vendor"}</option>
                          {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                        </Select>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          <Button loading={save.isPending} disabled={failed || !kept || preview.isPending} onClick={() => save.mutate(undefined)}>Add {kept} transaction{kept === 1 ? "" : "s"}</Button>
          {failed && <p className="text-muted">Remove the file that could not be read to continue.</p>}
        </div>
      )}
    </Modal>
  );
}
