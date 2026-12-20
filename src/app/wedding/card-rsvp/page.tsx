"use client";

import { EnvelopeSimple, Trash } from "@phosphor-icons/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Badge, Button } from "@/components/atoms";
import { StatCard } from "@/components/molecules";
import { DataTable, FilterSelect, Loaded, SearchBox, useDialogs } from "@/components/organisms";
import { PageLayout } from "@/components/templates";
import { api } from "@/lib/api";
import { day, matches } from "@/lib/planner";

/** A reply sent from an invitation card, on the wedding or the reception site. guests counts the signer; guestNames are the others. */
type CardRsvp = { id: string; event: "wedding" | "reception"; name: string; attending: boolean; guests: number; guestNames: string[]; createdAt: string; updatedAt: string };

const EVENTS = [{ value: "wedding", label: "Wedding" }, { value: "reception", label: "Reception" }];
const ANSWERS = [{ value: "yes", label: "Attending" }, { value: "no", label: "Declined" }];

export default function CardRsvps() {
  // Guests reply at any time, so the list checks for new ones while it is open.
  const q = useQuery({ queryKey: ["card-rsvps"], queryFn: () => api<CardRsvp[]>("/card-rsvps"), refetchInterval: 60_000 });
  const qc = useQueryClient(), dialogs = useDialogs();
  const [search, setSearch] = useState(""), [answer, setAnswer] = useState(""), [event, setEvent] = useState("");
  const all = q.data ?? [];
  const inEvent = all.filter((r) => !event || r.event === event); // the totals follow the event filter
  const rows = inEvent.filter((r) => matches(search, r.name, ...r.guestNames) && (!answer || r.attending === (answer === "yes")));
  const accepted = inEvent.filter((r) => r.attending);

  async function remove(r: CardRsvp) {
    if (!(await dialogs.confirm({ title: `Delete ${r.name}'s reply?`, message: "It can't be brought back.", confirmLabel: "Delete", tone: "danger" }))) return;
    try {
      await api(`/card-rsvps/${encodeURIComponent(r.id)}`, { method: "DELETE" });
      toast.success("Reply deleted");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    }
    void qc.invalidateQueries({ queryKey: ["card-rsvps"] });
  }

  return (
    <PageLayout title="Card RSVP" icon={EnvelopeSimple} error={q.error} description="Replies sent from the wedding and reception invitations">
      <Loaded q={q}>
        <div className="mb-4 grid gap-4 md:grid-cols-3">
          <StatCard label="People coming" value={String(accepted.reduce((n, r) => n + r.guests, 0))} sub="Including whoever signed" />
          <StatCard label="Accepted" value={String(accepted.length)} sub={`of ${inEvent.length} ${inEvent.length === 1 ? "reply" : "replies"}`} />
          <StatCard label="Declined" value={String(inEvent.length - accepted.length)} />
        </div>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <SearchBox value={search} onChange={setSearch} placeholder="Search names" />
          <FilterSelect label="Event" all="Both events" value={event} onChange={setEvent} options={EVENTS} />
          <FilterSelect label="Answer" all="All replies" value={answer} onChange={setAnswer} options={ANSWERS} />
        </div>
        <DataTable rows={rows} rowKey={(r) => r.id} emptyIcon={EnvelopeSimple} emptyText={all.length ? "No replies match" : "No replies yet. They appear here when guests sign the invitation card."}
          columns={[
            { key: "name", header: "Name", cell: (r) => <span className="break-words font-semibold text-ink">{r.name}</span> },
            { key: "event", header: "Event", cell: (r) => <Badge>{r.event === "reception" ? "Reception" : "Wedding"}</Badge> },
            { key: "answer", header: "Answer", cell: (r) => <Badge variant={r.attending ? "good" : "bad"}>{r.attending ? "Attending" : "Declined"}</Badge> },
            { key: "guests", header: "People", align: "right", cell: (r) => <span className="num">{r.attending ? r.guests : "—"}</span> },
            { key: "others", header: "Coming with them", cell: (r) => <span className="break-words">{r.guestNames.join(", ") || "—"}</span> },
            { key: "when", header: "Replied", cell: (r) => <span className="num whitespace-nowrap">{day(r.updatedAt)}</span> },
            { key: "actions", header: "", align: "right", cell: (r) => <Button variant="quiet" size="icon" icon={Trash} aria-label={`Delete ${r.name}'s reply`} onClick={() => remove(r)} /> },
          ]} />
      </Loaded>
    </PageLayout>
  );
}
