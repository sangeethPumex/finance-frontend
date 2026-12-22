"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { UploadSimple, Warning } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Button, Input } from "../atoms";
import { FormField, InlineError, Modal } from "../molecules";
import { importCardStatement, useWrite, type Card } from "@/lib/api";
import { cn } from "@/lib/cn";
import { shortDate } from "@/lib/dates";
import { inr } from "@/lib/money";

const KIND = { spend: "Spend", refund: "Refund", payment: "Payment" } as const;

/** Upload a card statement PDF: read it first, show the bill and what would be added, then save. */
export function CardStatementDialog({ card: c, onClose }: { card: Card; onClose: () => void }) {
  const [file, setFile] = useState<File>();
  const [password, setPassword] = useState("");
  const preview = useMutation({ mutationFn: () => importCardStatement(c.id, file!, password, false) });
  const save = useWrite(async () => {
    const r = await importCardStatement(c.id, file!, password, true);
    toast.success(r.add.length ? `Statement saved, ${r.add.length} transaction${r.add.length === 1 ? "" : "s"} added` : "Statement saved");
    onClose();
  });
  const r = preview.data, st = r?.statement;
  const busy = preview.isPending || save.isPending;
  // A change of input makes the shown reading stale.
  const reset = () => { preview.reset(); save.reset(); };

  return (
    <Modal title="Upload statement" subtitle={c.name} icon={UploadSimple} onClose={onClose} wide>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); preview.mutate(); }}>
        <FormField label="Statement PDF" hint={c.kind === "paylater" ? "Print the Amazon Pay transactions page (amazon.in/gp/payment/statement) to PDF. Pay Later spends are added. Up to 10 MB." : "Federal Bank One, HDFC Bank and Axis Bank Neo card statements can be read. Up to 10 MB."}>
          <Input type="file" required disabled={busy} accept=".pdf,application/pdf" onChange={(e) => { setFile(e.target.files?.[0]); reset(); }} />
        </FormField>
        <FormField label="PDF password" hint="Only if the PDF asks for one. It is not saved.">
          <Input type="password" autoComplete="off" value={password} disabled={busy} onChange={(e) => { setPassword(e.target.value); reset(); }} />
        </FormField>
        <Button type="submit" variant={r ? "ghost" : "solid"} loading={preview.isPending} disabled={!file || save.isPending}>Read statement</Button>
      </form>
      <div className="mt-3 empty:hidden"><InlineError error={preview.error ?? save.error} /></div>

      {r && st && (
        <div className="mt-5 space-y-5 text-[13px]">
          {!r.no_bill && <>
          <div className="grid grid-cols-2 gap-4 border border-line p-4 sm:grid-cols-4">
            {([["Statement date", shortDate(st.statement_date)], ["Pay by", shortDate(st.due_date)], ["Total due", inr(st.total_due_paise)], ["Minimum due", inr(st.min_due_paise)]] as const).map(([k, v]) => (
              <div key={k}><div className="text-[12px] text-muted">{k}</div><div className="num mt-0.5 text-[16px] font-semibold">{v}</div></div>
            ))}
          </div>
          <dl className="space-y-1.5">
            {([["Opening balance", st.opening_paise, ""], ["New spends", st.spends_paise, "+"], ["Interest and fees", st.charges_paise, "+"], ["Payments, refunds and credits", st.credits_paise, "−"]] as const).map(([k, v, sign]) => (
              <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{sign && `${sign} `}{k}</dt><dd className="num font-medium">{inr(v)}</dd></div>
            ))}
            <div className="flex justify-between gap-3 border-t border-line pt-1.5 font-semibold"><dt>= Total due</dt><dd className="num">{inr(st.total_due_paise)}</dd></div>
          </dl>
          </>}

          {r.rows_error ? (
            <p className="flex items-start gap-1.5 bg-warn-bg p-3 text-warn"><Warning size={14} weight="bold" className="mt-0.5 shrink-0" /><span>The bill was read, but its transaction list could not be checked ({r.rows_error}). Saving keeps the bill and adds no transactions.</span></p>
          ) : (
            <div>
              <p><span className="font-semibold">{r.add.length} transaction{r.add.length === 1 ? "" : "s"} to add</span>, {r.already_there} already recorded from SMS.</p>
              {r.add.length > 0 && (
                <ul className="mt-2 max-h-[34dvh] divide-y divide-line-soft overflow-y-auto border border-line">
                  {r.add.map((a, i) => (
                    <li key={i} className="flex items-center justify-between gap-3 px-3 py-2">
                      <span className="min-w-0"><span className="block truncate font-medium">{a.vendor}{a.unknown_vendor && <span className="ml-2 bg-warn/10 px-1.5 py-0.5 text-[10px] font-medium text-warn">Review</span>}</span><span className="text-[12px] text-muted">{shortDate(a.date)} · {KIND[a.kind]}</span></span>
                      <span className={cn("num shrink-0 font-semibold", a.kind === "spend" ? "text-ink" : a.kind === "payment" ? "text-repaid" : "text-up")}>{a.kind === "spend" ? "−" : "+"}{inr(a.paise)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <Button loading={save.isPending} disabled={preview.isPending || (!!r.no_bill && !r.add.length)} onClick={() => save.mutate(undefined)}>{r.no_bill ? (r.add.length ? `Add ${r.add.length}` : "Nothing new to add") : r.rows_error || !r.add.length ? "Save statement" : `Save statement and add ${r.add.length}`}</Button>
        </div>
      )}
    </Modal>
  );
}
