"use client";

import { Receipt } from "@phosphor-icons/react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState, Tabs } from "@/components/molecules";
import { FilePicker, Loaded, ReceiptGrid, uploadAll } from "@/components/organisms";
import { PageLayout } from "@/components/templates";
import { useReceipts, useSave } from "@/lib/planner";

export default function Receipts() {
  const q = useReceipts(), save = useSave();
  const [filter, setFilter] = useState<"all" | "unlinked">("all"), [busy, setBusy] = useState(false);
  const rows = q.rows.filter((r) => filter === "all" || !r.expenseId);
  const upload = async (files: File[]) => {
    setBusy(true);
    await save(async () => { const n = await uploadAll(files); if (n) toast.success(`${n} uploaded`); });
    setBusy(false);
  };
  return (
    <PageLayout title="Bill Attachments" icon={Receipt} error={q.error} description="Bills, receipts and files, linked to expenses"
      action={busy ? <span role="status" className="text-[13px] text-muted">Uploading…</span> : <FilePicker label="Upload files" onFiles={upload} />}>
      <Loaded q={q}>
        <div className="mb-4"><Tabs value={filter} onChange={setFilter} items={[{ value: "all", label: "All" }, { value: "unlinked", label: "Not linked to an expense" }]} /></div>
        {rows.length === 0 ? <EmptyState icon={Receipt}>{q.rows.length ? "All receipts are linked." : "No receipts yet. Upload a photo or a PDF; you can link it to an expense afterwards."}</EmptyState> : <ReceiptGrid receipts={rows} />}
      </Loaded>
    </PageLayout>
  );
}
