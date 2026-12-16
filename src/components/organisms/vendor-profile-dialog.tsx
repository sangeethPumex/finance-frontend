"use client";

import { useState } from "react";
import { PencilSimple } from "@phosphor-icons/react";
import { api, NAME_KEYS, useAct, type Vendor } from "@/lib/api";
import { parseLocation } from "@/lib/location";
import { Button, Input } from "../atoms";
import { FormField, InlineError, Modal } from "../molecules";

const MAX_PHOTO = 10 << 20;

/** The vendor page's Edit button: a description, a photo (stored in S3) and a fixed place. The place moves every payment of this vendor that has no location of its own. */
export function VendorProfileDialog({ vendor }: { vendor: Vendor }) {
  const act = useAct(NAME_KEYS);
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [drop, setDrop] = useState(false);
  const place = vendor.lat != null && vendor.lng != null ? `${vendor.lat}, ${vendor.lng}` : "";
  const close = () => { setOpen(false); setErr(""); setDrop(false); };

  const save = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const loc = String(f.get("location") ?? "").trim(), spot = parseLocation(loc);
    const photo = f.get("photo") as File | null;
    if (loc && !spot) return setErr("No coordinates found. Short maps.app.goo.gl links: open them and copy the full link.");
    if (photo?.size && (!/^image\/(png|jpeg|webp)$/.test(photo.type) || photo.size > MAX_PHOTO)) return setErr("Use a PNG, JPEG or WebP image under 10 MB.");
    setErr(""); setBusy(true);
    act(async () => {
      await api(`/vendors/${vendor.id}`, { method: "PATCH", body: { description: String(f.get("description") ?? ""), ...(loc !== place && { location: spot ?? { lat: null, lng: null } }) } });
      if (photo?.size) {
        const res = await fetch(`/api/vendors/${vendor.id}/photo`, { method: "PUT", headers: { "Content-Type": photo.type }, body: photo });
        if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? `Photo upload failed (${res.status})`);
      } else if (drop) await api(`/vendors/${vendor.id}/photo`, { method: "DELETE" });
    }, { ok: "Vendor saved", onDone: close, onSettled: () => setBusy(false) });
  };

  return (
    <>
      <Button variant="ghost" icon={PencilSimple} onClick={() => setOpen(true)}>Edit details</Button>
      {open && (
        <Modal title={`Edit ${vendor.name}`} subtitle="Description, photo and location" icon={PencilSimple} onClose={close}>
          <form onSubmit={save} className="grid gap-3">
            <FormField label="Description">
              <textarea name="description" rows={3} maxLength={2000} defaultValue={vendor.description ?? ""} aria-label="Description" className="w-full border border-line bg-transparent px-3 py-2 text-[13px] text-ink outline-none focus:border-ink" />
            </FormField>
            <FormField label="Photo" hint="PNG, JPEG or WebP, up to 10 MB. Choosing a file replaces the current photo.">
              <Input name="photo" type="file" accept="image/png,image/jpeg,image/webp" aria-label="Photo" />
            </FormField>
            {vendor.has_photo && (
              <label className="flex items-center gap-2 text-[12px] text-muted"><input type="checkbox" checked={drop} onChange={(e) => setDrop(e.target.checked)} />Remove the current photo</label>
            )}
            <FormField label="Fixed location" hint="Latitude, longitude or a full Google Maps link. Every payment to this vendor without a location of its own moves here. Empty removes it.">
              <Input name="location" defaultValue={place} placeholder="12.9716, 77.5946" aria-label="Fixed location" />
            </FormField>
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
              <Button type="submit" loading={busy}>Save</Button>
              <Button variant="ghost" onClick={close}>Cancel</Button>
              <InlineError error={err} />
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
