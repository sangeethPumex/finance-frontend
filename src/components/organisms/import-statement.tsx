"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { UploadSimple, Warning } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Button, Input } from "../atoms";
import { FormField, InlineError, Modal } from "../molecules";
import { importStatements, useWrite, type Account } from "@/lib/api";
import { shortDate } from "@/lib/dates";
import { inr } from "@/lib/money";

/** The banks whose statement layouts the backend reads. */
export const canImportStatement = (bank: string) => /hdfc|kotak|union/i.test(bank);

/** Upload statements for one account: check them first, then add what is missing. */
export function ImportStatement({ a }: { a: Account }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" icon={UploadSimple} onClick={() => setOpen(true)}>Import statement</Button>
      {open && <ImportDialog a={a} onClose={() => setOpen(false)} />}
    </>
  );
}

function ImportDialog({ a, onClose }: { a: Account; onClose: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [password, setPassword] = useState("");
  const preview = useMutation({ mutationFn: () => importStatements(a.id, files, password, false) });
  const save = useWrite(async () => {
    const r = await importStatements(a.id, files, password, true);
    toast.success(`${r.add.length} transaction${r.add.length === 1 ? "" : "s"} added`);
    onClose();
  });
  const report = preview.data;
  const failed = report?.files.some((f) => f.error);
  const busy = preview.isPending || save.isPending;
  // A change of input makes the shown check stale.
  const reset = () => { preview.reset(); save.reset(); };

  return (
    <Modal title="Import statement" subtitle={a.name} icon={UploadSimple} onClose={onClose} wide>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); preview.mutate(); }}>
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
          {report.add.length > 0 && (
            <ul className="max-h-64 divide-y divide-line-soft overflow-y-auto border border-line">
              {report.add.map((r, i) => (
                <li key={i} className="flex items-center justify-between gap-3 px-3 py-2" title={r.narration}>
                  <span className="min-w-0"><span className="block truncate font-medium">{r.name || r.narration}</span><span className="text-[12px] text-muted">{shortDate(r.date)} · {r.type.replaceAll("_", " ")}{!r.known_vendor && r.type !== "transfer" && " · needs review"}</span></span>
                  <span className="num shrink-0 font-semibold">{r.direction === "credit" ? "+" : "−"}{inr(r.paise)}</span>
                </li>
              ))}
            </ul>
          )}
          <Button loading={save.isPending} disabled={failed || !report.add.length || preview.isPending} onClick={() => save.mutate(undefined)}>Add {report.add.length} transaction{report.add.length === 1 ? "" : "s"}</Button>
          {failed && <p className="text-muted">Remove the file that could not be read to continue.</p>}
        </div>
      )}
    </Modal>
  );
}
