"use client";

import { useState } from "react";
import { PencilSimple, Trash, type Icon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { cn } from "@/lib/cn";
import { get, initialText, readFields, type Field, type Option } from "@/lib/planner-form";
import { Button, Input, Select } from "../atoms";
import { fieldClass } from "../atoms/field";
import { DatePicker, FormField, InlineError, Modal, PanelSkeleton } from "../molecules";
import { useDialogs } from "./dialogs";

function Control({ f, value }: { f: Field; value: unknown }) {
  const text = initialText(f, value), wide = cn((f.wide || f.type === "textarea" || f.type === "multi") && "sm:col-span-2");
  if (f.type === "checkbox") {
    return <label className={cn("flex min-h-9 cursor-pointer items-center gap-2.5 text-[13px]", wide)}><input type="checkbox" name={f.name} defaultChecked={!!value} className="size-4 accent-ink" />{f.label}</label>;
  }
  if (f.type === "multi") {
    const on = (value as string[] | undefined) ?? [];
    return (
      <fieldset className={wide}>
        <legend className="mb-1.5 text-xs font-semibold text-sub">{f.label}</legend>
        <div className="flex max-h-60 flex-wrap gap-x-5 gap-y-1 overflow-y-auto">
          {f.options?.map((o) => <label key={o.value} className="flex min-h-9 cursor-pointer items-center gap-2 text-[13px]"><input type="checkbox" name={f.name} value={o.value} defaultChecked={on.includes(o.value)} className="size-4 accent-ink" />{o.label}</label>)}
        </div>
        {f.hint && <p className="mt-1 text-xs text-faint">{f.hint}</p>}
      </fieldset>
    );
  }
  const common = { name: f.name, "aria-label": f.label, placeholder: f.placeholder, required: f.required };
  return (
    <FormField label={f.label} hint={f.hint} className={wide}>
      {f.type === "select" ? (
        <Select {...common} defaultValue={text || (f.nullable ? "" : f.options?.[0]?.value)}>
          {f.nullable && <option value="">{f.placeholder ?? "None"}</option>}
          {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select>
      ) : f.type === "date" ? (
        <DatePicker name={f.name} defaultValue={text} clearable aria-label={f.label} />
      ) : f.type === "textarea" ? (
        <textarea {...common} defaultValue={text} rows={3} className={cn(fieldClass(), "h-auto py-2")} />
      ) : (
        <Input {...common} defaultValue={text} type={f.type === "number" || f.type === "money" || f.type === "tags" ? "text" : f.type ?? "text"}
          inputMode={f.type === "money" ? "decimal" : f.type === "number" ? "numeric" : undefined} autoComplete="off" />
      )}
    </FormField>
  );
}

export type RecordFormProps = {
  fields: Field[];
  /** The record being edited; field names are looked up in it. */
  initial?: object;
  /** Resolve true when saved. */
  onSave: (values: Record<string, unknown>) => Promise<boolean>;
  saveLabel?: string;
  footer?: React.ReactNode;
  children?: React.ReactNode;
};

/** Config-driven form for the planner's records, built from the shared field atoms. */
export function RecordForm({ fields, initial, onSave, saveLabel = "Save", footer, children }: RecordFormProps) {
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  return (
    <form
      noValidate
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const { values, error } = readFields(fields, new FormData(e.currentTarget));
        setError(error ?? "");
        if (error) return;
        setBusy(true);
        try { await onSave(values); } catch (x) { toast.error(x instanceof Error ? x.message : "Something went wrong"); }
        setBusy(false);
      }}
    >
      {fields.map((f) => <Control key={f.name} f={f} value={get(initial, f.name)} />)}
      {children && <div className="sm:col-span-2">{children}</div>}
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4 sm:col-span-2">
        <Button type="submit" loading={busy}>{saveLabel}</Button>
        {footer}
        <InlineError error={error} />
      </div>
    </form>
  );
}

/** RecordForm in a popup. It closes after a save or a confirmed delete that worked. */
export function RecordDialog({ title, subtitle, icon = PencilSimple, onClose, onSave, onDelete, deleteMessage, ...form }: Omit<RecordFormProps, "footer"> & {
  title: string; subtitle?: string; icon?: Icon; onClose: () => void; onDelete?: () => Promise<boolean>; deleteMessage?: string;
}) {
  const dialogs = useDialogs();
  return (
    <Modal title={title} subtitle={subtitle} icon={icon} onClose={onClose}>
      <RecordForm {...form}
        onSave={async (v) => { const ok = await onSave(v); if (ok) onClose(); return ok; }}
        footer={<>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          {onDelete && <Button variant="ghost" icon={Trash} className="ml-auto text-loss" onClick={async () => { if (await dialogs.confirm({ title: "Delete this?", message: deleteMessage, confirmLabel: "Delete", tone: "danger" }) && await onDelete()) onClose(); }}>Delete</Button>}
        </>} />
    </Modal>
  );
}

/** A list filter whose first choice means "no filter". */
export function FilterSelect({ label, all, value, onChange, options }: { label: string; all: string; value: string; onChange: (v: string) => void; options: Option[] }) {
  return (
    <Select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{all}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </Select>
  );
}

/** The skeleton while loading, nothing after a failed load (PageLayout shows the error), else the content. */
export function Loaded({ q, children }: { q: { isLoading: boolean; data?: unknown }; children: React.ReactNode }) {
  return q.isLoading ? <PanelSkeleton /> : q.data === undefined ? null : <>{children}</>;
}
