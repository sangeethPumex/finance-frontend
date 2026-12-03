"use client";

import { Gift as GiftIcon, Plus } from "@phosphor-icons/react";
import { useState } from "react";
import { Badge, Button } from "@/components/atoms";
import { BarRow, Card, StatCard } from "@/components/molecules";
import { DataTable, FilterSelect, Loaded, RecordDialog, SearchBox } from "@/components/organisms";
import { PageLayout } from "@/components/templates";
import { inr } from "@/lib/money";
import { choices, EVENTS, GIFT_TYPES, labelOf, matches, nameOf, send, useGifts, useGuests, useSave, useTeam, type Gift } from "@/lib/planner";
import type { Field } from "@/lib/planner-form";

function GiftDialog({ gift, onClose }: { gift: Gift | null; onClose: () => void }) {
  const guests = useGuests(), team = useTeam(), save = useSave();
  const fields: Field[] = [
    { name: "guestId", label: "Guest", type: "select", nullable: true, placeholder: "Not on the list", options: choices(guests.rows) },
    { name: "giverName", label: "Giver's name", hint: "Needed when no guest is picked" },
    { name: "event", label: "Event", type: "select", options: EVENTS },
    { name: "type", label: "Type", type: "select", options: GIFT_TYPES },
    { name: "amountPaise", label: "Amount or value (₹)", type: "money" },
    { name: "receivedBy", label: "Received by", type: "select", nullable: true, options: choices(team.rows) },
    { name: "description", label: "Description", wide: true },
    { name: "thankYouSent", label: "Thank-you sent", type: "checkbox" },
    { name: "notes", label: "Notes", type: "textarea" },
  ];
  return (
    <RecordDialog title={gift ? "Edit gift" : "Add gift"} icon={GiftIcon} fields={fields} initial={gift ?? { event: "wedding", type: "cash" }} onClose={onClose}
      onSave={(v) => save(async () => {
        const giverName = (v.giverName as string) || nameOf(guests.rows, v.guestId as string | null);
        if (!giverName) throw new Error("Pick a guest or enter who gave it");
        await (gift ? send(`/gifts/${gift.id}`, "PATCH", { ...v, giverName }) : send("/gifts", "POST", { ...v, giverName }));
      }, "Gift saved")}
      onDelete={gift ? () => save(() => send(`/gifts/${gift.id}`, "DELETE"), "Gift deleted") : undefined} />
  );
}

export default function Gifts() {
  const q = useGifts(), team = useTeam(), save = useSave();
  const [search, setSearch] = useState(""), [event, setEvent] = useState(""), [type, setType] = useState("");
  const [editing, setEditing] = useState<{ gift: Gift | null }>();
  const rows = q.rows.filter((g) => matches(search, g.giverName, g.description, g.notes) && (!event || g.event === event) && (!type || g.type === type));
  const total = (list: Gift[]) => list.reduce((n, g) => n + g.amountPaise, 0), all = total(q.rows);
  const byType = GIFT_TYPES.map((t) => ({ ...t, list: q.rows.filter((g) => g.type === t.value) })).filter((t) => t.list.length);
  return (
    <PageLayout title="Gifts" icon={GiftIcon} error={q.error} description="What you've received, and from whom" action={<Button icon={Plus} onClick={() => setEditing({ gift: null })}>Add gift</Button>}>
      <Loaded q={q}>
        <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-3">
          <StatCard label="Gifts" value={String(q.rows.length)} sub={EVENTS.map((e) => `${e.label} ${inr(total(q.rows.filter((g) => g.event === e.value)))}`).join(" · ")} />
          <StatCard label="Total value" value={inr(all)} />
          <StatCard label="Thank-yous due" value={String(q.rows.filter((g) => !g.thankYouSent).length)} />
        </div>
        {byType.length > 0 && <Card title="By type" className="mb-4"><div className="space-y-3">{byType.map((t) => <BarRow key={t.value} label={`${t.label} × ${t.list.length}`} value={inr(total(t.list))} ratio={all ? total(t.list) / all : 0} />)}</div></Card>}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <SearchBox value={search} onChange={setSearch} placeholder="Search gifts" />
          <FilterSelect label="Event" all="All events" value={event} onChange={setEvent} options={EVENTS} />
          <FilterSelect label="Type" all="Any type" value={type} onChange={setType} options={GIFT_TYPES} />
        </div>
        <DataTable rows={rows} rowKey={(g) => g.id} emptyIcon={GiftIcon} emptyText={q.rows.length ? "No gifts match" : "No gifts recorded"}
          columns={[
            { key: "giver", header: "Giver", cell: (g) => <button type="button" className="text-left font-semibold text-ink hover:underline" onClick={() => setEditing({ gift: g })}>{g.giverName || "Unknown giver"}</button> },
            { key: "event", header: "Event", cell: (g) => labelOf(EVENTS, g.event) },
            { key: "type", header: "Type", cell: (g) => labelOf(GIFT_TYPES, g.type) },
            { key: "desc", header: "Description", cell: (g) => g.description || "—" },
            { key: "by", header: "Received by", cell: (g) => nameOf(team.rows, g.receivedBy) || "—" },
            { key: "amount", header: "Amount", align: "right", cell: (g) => <span className="num">{g.amountPaise ? inr(g.amountPaise) : "—"}</span> },
            { key: "thanks", header: "Thank-you", cell: (g) => (
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input type="checkbox" className="size-4 accent-ink" checked={g.thankYouSent} aria-label={`Thank-you sent to ${g.giverName}`} onChange={(e) => { const thankYouSent = e.target.checked; void save(() => send(`/gifts/${g.id}`, "PATCH", { thankYouSent })); }} />
                <Badge variant={g.thankYouSent ? "good" : "warn"}>{g.thankYouSent ? "Sent" : "Due"}</Badge>
              </label>) },
          ]} />
      </Loaded>
      {editing && <GiftDialog gift={editing.gift} onClose={() => setEditing(undefined)} />}
    </PageLayout>
  );
}
