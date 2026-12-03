"use client";

import { DownloadSimple, Plus, UploadSimple, Users } from "@phosphor-icons/react";
import { useState } from "react";
import { Badge, Button, Select } from "@/components/atoms";
import { Modal, StatCard } from "@/components/molecules";
import { DataTable, FilterSelect, Loaded, RecordDialog, SearchBox } from "@/components/organisms";
import { PageLayout } from "@/components/templates";
import { EVENTS, FOODS, labelOf, matches, RSVPS, send, SIDES, telHref, useGuests, useSave, type EventKey, type Guest, type ImportResult } from "@/lib/planner";
import type { Field } from "@/lib/planner-form";

const FIELDS: Field[] = [
  { name: "name", label: "Name", required: true, wide: true },
  { name: "side", label: "Side", type: "select", options: SIDES },
  { name: "group", label: "Group / family", placeholder: "Cousins" },
  { name: "phone", label: "Phone", type: "tel" },
  { name: "email", label: "Email", type: "email" },
  { name: "adults", label: "Adults", type: "number" },
  { name: "kids", label: "Kids", type: "number" },
  { name: "food", label: "Food preference", type: "select", options: FOODS },
  { name: "events", label: "Invited to", type: "multi", options: EVENTS },
  { name: "rsvp.wedding", label: "Wedding RSVP", type: "select", options: RSVPS },
  { name: "rsvp.reception", label: "Reception RSVP", type: "select", options: RSVPS },
  { name: "needsAccommodation", label: "Needs accommodation", type: "checkbox" },
  { name: "invitationSent", label: "Invitation sent", type: "checkbox" },
  { name: "notes", label: "Notes", type: "textarea" },
];
const BLANK = { side: "both", adults: 1, kids: 0, food: "veg", events: ["wedding", "reception"], rsvp: { wedding: "pending", reception: "pending" } };
const TEMPLATE = "name,side,group,phone,email,events,rsvp_wedding,rsvp_reception,adults,kids,food,needs_accommodation,invitation_sent,notes\r\nAsha Nair,bride,Cousins,9876543210,asha@example.com,wedding;reception,pending,pending,2,1,veg,yes,no,\r\n";
const heads = (g: Guest) => g.adults + g.kids;

function ImportDialog({ onClose }: { onClose: () => void }) {
  const save = useSave();
  const [csv, setCsv] = useState(""), [result, setResult] = useState<ImportResult>(), [busy, setBusy] = useState(false);
  return (
    <Modal title="Import guests" subtitle="Adds new guests; never overwrites existing ones" icon={UploadSimple} onClose={onClose}>
      <div className="space-y-4 text-[13px]">
        <p className="text-sub">Upload or paste a CSV with a header row. Only <strong>name</strong> is required; events can be <code>wedding;reception</code>.</p>
        <input type="file" accept=".csv,text/csv" aria-label="CSV file" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setCsv(await f.text()); setResult(undefined); } }} />
        <textarea aria-label="CSV text" rows={6} value={csv} onChange={(e) => { setCsv(e.target.value); setResult(undefined); }} placeholder={"name,side,phone\nAsha Nair,bride,9876543210"} className="w-full rounded-md border border-line p-3 font-mono text-xs" />
        <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`} download="guest-import-template.csv" className="font-medium text-ink underline">Download template</a>
        {result && (
          <div role="status" className="border-t border-line pt-3">
            <p className="font-medium text-gain">Imported {result.imported}.</p>
            {result.skipped > 0 && <><p className="mt-1">Skipped {result.skipped}:</p><ul className="list-disc pl-5 text-muted">{result.errors.slice(0, 10).map((e) => <li key={e.line}>Line {e.line}: {e.message}</li>)}</ul></>}
          </div>
        )}
        <div className="flex gap-2 border-t border-line pt-4">
          {result ? <Button onClick={onClose}>Done</Button> : (
            <Button loading={busy} disabled={!csv.trim()} onClick={async () => { setBusy(true); await save(async () => setResult(await send<ImportResult>("/guests/import", "POST", { csv }))); setBusy(false); }}>Import</Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

export default function Guests() {
  const q = useGuests(), save = useSave();
  const [search, setSearch] = useState(""), [side, setSide] = useState(""), [event, setEvent] = useState(""), [rsvp, setRsvp] = useState("");
  const [editing, setEditing] = useState<{ guest: Guest | null }>(), [importing, setImporting] = useState(false);
  const rows = q.rows.filter((g) =>
    matches(search, g.name, g.group, g.phone, g.email) && (!side || g.side === side) && (!event || g.events.includes(event as EventKey)) &&
    (!rsvp || (event ? [event as EventKey] : g.events).some((e) => g.rsvp[e] === rsvp)));
  const rsvpCell = (g: Guest, ev: EventKey) => !g.events.includes(ev) ? <span className="text-muted">—</span> : (
    <Select size="sm" aria-label={`${labelOf(EVENTS, ev)} RSVP for ${g.name}`} value={g.rsvp[ev]} onChange={(e) => save(() => send(`/guests/${g.id}`, "PATCH", { rsvp: { ...g.rsvp, [ev]: e.target.value } }))}>
      {RSVPS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
    </Select>
  );
  return (
    <PageLayout title="Guests" icon={Users} error={q.error} description="Invitations, RSVPs and headcount" action={
      <div className="flex flex-wrap gap-2">
        <Button variant="ghost" icon={UploadSimple} onClick={() => setImporting(true)}>Import</Button>
        <a href="/api/planner/guests/export" download="guests.csv" className="inline-flex h-11 items-center gap-2 rounded-md border border-strong px-4 text-[13px] font-medium text-muted hover:bg-tint md:h-9"><DownloadSimple size={14} />Export</a>
        <Button icon={Plus} onClick={() => setEditing({ guest: null })}>Add guest</Button>
      </div>}>
      <Loaded q={q}>
        <div className="mb-4 grid gap-4 md:grid-cols-2">
          {EVENTS.map((e) => {
            const ev = e.value as EventKey, invited = q.rows.filter((g) => g.events.includes(ev)), count = (...s: string[]) => invited.filter((g) => s.includes(g.rsvp[ev])).length;
            const coming = invited.filter((g) => g.rsvp[ev] === "yes").reduce((n, g) => n + heads(g), 0);
            return <StatCard key={ev} label={`${e.label} headcount`} value={`${coming} of ${invited.reduce((n, g) => n + heads(g), 0)}`}
              sub={`${invited.length} invited · ${count("yes")} confirmed · ${count("pending", "maybe")} pending · ${count("no")} declined`} />;
          })}
        </div>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <SearchBox value={search} onChange={setSearch} placeholder="Search guests" />
          <FilterSelect label="Side" all="Any side" value={side} onChange={setSide} options={SIDES} />
          <FilterSelect label="Event" all="All events" value={event} onChange={setEvent} options={EVENTS} />
          <FilterSelect label="RSVP" all="Any RSVP" value={rsvp} onChange={setRsvp} options={RSVPS} />
        </div>
        <DataTable rows={rows} rowKey={(g) => g.id} emptyIcon={Users} emptyText={q.rows.length ? "No guests match" : "No guests yet. Add them one by one, or import a CSV."}
          columns={[
            { key: "name", header: "Guest", cell: (g) => <button type="button" className="text-left font-semibold text-ink hover:underline" onClick={() => setEditing({ guest: g })}>{g.name}</button> },
            { key: "phone", header: "Phone", cell: (g) => g.phone ? <a href={telHref(g.phone)} className="num underline">{g.phone}</a> : "—" },
            { key: "side", header: "Side", cell: (g) => [labelOf(SIDES, g.side), g.group].filter(Boolean).join(" · ") },
            { key: "w", header: "Wedding RSVP", cell: (g) => rsvpCell(g, "wedding") },
            { key: "r", header: "Reception RSVP", cell: (g) => rsvpCell(g, "reception") },
            { key: "heads", header: "Heads", align: "right", cell: (g) => <span className="num">{g.adults}{g.kids ? ` + ${g.kids}` : ""}</span> },
            { key: "food", header: "Food", cell: (g) => labelOf(FOODS, g.food) },
            { key: "flags", header: "Flags", cell: (g) => <span className="inline-flex flex-wrap gap-1">{g.needsAccommodation && <Badge variant="solid">Needs stay</Badge>}{!g.invitationSent && <Badge variant="warn">Invite not sent</Badge>}</span> },
          ]} />
      </Loaded>
      {editing && <RecordDialog title={editing.guest ? "Edit guest" : "Add guest"} icon={Users} fields={FIELDS} initial={editing.guest ?? BLANK} onClose={() => setEditing(undefined)}
        onSave={(v) => save(() => (editing.guest ? send(`/guests/${editing.guest.id}`, "PATCH", v) : send("/guests", "POST", v)), "Guest saved")}
        onDelete={editing.guest ? () => save(() => send(`/guests/${editing.guest!.id}`, "DELETE"), "Guest removed") : undefined} deleteMessage="They'll also be removed from any hotel room." />}
      {importing && <ImportDialog onClose={() => setImporting(false)} />}
    </PageLayout>
  );
}
