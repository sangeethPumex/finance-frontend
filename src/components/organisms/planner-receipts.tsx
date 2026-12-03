"use client";

import { useState } from "react";
import { FilePdf, Paperclip, UploadSimple } from "@phosphor-icons/react";
import { toast } from "sonner";
import { cn } from "@/lib/cn";
import { inr } from "@/lib/money";
import { day, send, useExpenses, usePlanner, useSave, type Receipt } from "@/lib/planner";
import { Button, Select } from "../atoms";
import { FormField, Modal, Skeleton } from "../molecules";
import { useDialogs } from "./dialogs";

const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf";
const MAX_BYTES = 15 * 1024 * 1024;

/** Browser to the signed storage URL, then the API records the file. */
export async function uploadReceipt(file: File, expenseId?: string | null) {
  if (file.size > MAX_BYTES) throw new Error(`${file.name} is larger than 15 MB`);
  const meta = { fileName: file.name, mimeType: file.type || "application/octet-stream", sizeBytes: file.size };
  const { uploadUrl, s3Key } = await send<{ uploadUrl: string; s3Key: string }>("/receipts/upload-url", "POST", meta);
  const put = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": meta.mimeType }, body: file });
  if (!put.ok) throw new Error(`${file.name}: upload failed (${put.status})`);
  await send("/receipts", "POST", { ...meta, s3Key, expenseId: expenseId ?? null });
}

export function FilePicker({ label, onFiles }: { label: string; onFiles: (files: File[]) => void }) {
  return (
    <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-md border border-strong px-4 text-[13px] font-medium text-muted focus-within:outline-2 hover:bg-tint md:h-9">
      <UploadSimple size={14} />{label}
      <input type="file" multiple accept={ACCEPT} className="sr-only" onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ""; }} />
    </label>
  );
}

const useViewUrl = (id: string, enabled = true) => usePlanner<{ url: string }>(`receipts/${id}/view-url`, enabled);

function Thumb({ r }: { r: Receipt }) {
  const image = /^image\/(jpeg|png|webp)$/.test(r.mimeType);
  const q = useViewUrl(r.id, image);
  if (!image) return <span className="grid aspect-square w-full place-items-center border border-line bg-tint text-ink"><FilePdf size={28} /></span>;
  // eslint-disable-next-line @next/next/no-img-element
  return q.data ? <img src={q.data.url} alt={r.fileName} loading="lazy" className="aspect-square w-full border border-line object-cover" /> : <Skeleton className="aspect-square w-full" />;
}

function Viewer({ r, onClose }: { r: Receipt; onClose: () => void }) {
  const q = useViewUrl(r.id), expenses = useExpenses(), save = useSave(), dialogs = useDialogs();
  return (
    <Modal title={r.fileName} subtitle={`Uploaded ${day(r.createdAt)}`} icon={Paperclip} onClose={onClose} wide>
      <div className="grid min-h-48 place-items-center bg-tint">
        {!q.data ? <p className="p-6 text-muted">{q.error ? "Couldn't load this file." : "Loading…"}</p>
          : r.mimeType === "application/pdf" ? <iframe src={q.data.url} title={r.fileName} className="h-[55dvh] w-full" />
          // eslint-disable-next-line @next/next/no-img-element
          : <img src={q.data.url} alt={r.fileName} className="max-h-[55dvh] w-full object-contain" />}
      </div>
      <FormField label="Linked expense" className="mt-4">
        <Select aria-label="Linked expense" value={r.expenseId ?? ""} onChange={async (e) => { const expenseId = e.target.value || null; if (await save(() => send(`/receipts/${r.id}`, "PATCH", { expenseId }), expenseId ? "Linked" : "Unlinked")) onClose(); }}>
          <option value="">Not linked</option>
          {expenses.rows.map((x) => <option key={x.id} value={x.id}>{x.item} · {inr(x.actualPaise || x.estimatedPaise)}</option>)}
        </Select>
      </FormField>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {q.data && <a href={q.data.url} target="_blank" rel="noopener noreferrer" className="text-[13px] font-medium text-ink underline">Open full size</a>}
        <Button variant="ghost" className="ml-auto text-loss" onClick={async () => { if (await dialogs.confirm({ title: "Delete this receipt?", confirmLabel: "Delete", tone: "danger" }) && await save(() => send(`/receipts/${r.id}`, "DELETE"), "Receipt deleted")) onClose(); }}>Delete</Button>
      </div>
    </Modal>
  );
}

export function ReceiptGrid({ receipts, className }: { receipts: Receipt[]; className?: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const viewing = receipts.find((r) => r.id === open);
  return (
    <>
      <ul className={cn("grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6", className)}>
        {receipts.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => setOpen(r.id)} aria-label={`View ${r.fileName}`} className="block w-full text-left">
              <Thumb r={r} /><span className="mt-1 block truncate text-xs">{r.fileName}{r.expenseId ? " · linked" : ""}</span>
            </button>
          </li>
        ))}
      </ul>
      {viewing && <Viewer r={viewing} onClose={() => setOpen(null)} />}
    </>
  );
}

/** Uploads each file, naming the ones that failed instead of stopping at the first. */
export async function uploadAll(files: File[], expenseId?: string | null) {
  let failed = 0;
  for (const f of files) await uploadReceipt(f, expenseId).catch((e) => { failed++; toast.error(e instanceof Error ? e.message : `${f.name}: upload failed`); });
  return files.length - failed;
}
