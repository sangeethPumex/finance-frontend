"use client";

import { Bed, Plus } from "@phosphor-icons/react";
import { useState } from "react";
import { Button, Select } from "@/components/atoms";
import { Card, EmptyState, ListRow, RowList, Tabs, Tag } from "@/components/molecules";
import { Loaded, RecordDialog } from "@/components/organisms";
import { PageLayout } from "@/components/templates";
import { cn } from "@/lib/cn";
import { inr } from "@/lib/money";
import { day, send, telHref, useGuests, useHotels, useSave, webHref, type Guest, type Hotel, type Room } from "@/lib/planner";
import type { Field } from "@/lib/planner-form";

const HOTEL_FIELDS: Field[] = [
  { name: "name", label: "Hotel name", required: true, wide: true },
  { name: "address", label: "Address", wide: true },
  { name: "mapUrl", label: "Map link", placeholder: "https://maps.app.goo.gl/…" },
  { name: "contact", label: "Contact (phone or name)" },
  { name: "confirmationNo", label: "Confirmation number" },
  { name: "roomsBooked", label: "Rooms booked", type: "number" },
  { name: "checkIn", label: "Check-in", type: "date" },
  { name: "checkOut", label: "Check-out", type: "date" },
  { name: "totalPaise", label: "Total to pay (₹)", type: "money" },
  { name: "advancePaise", label: "Advance paid (₹)", type: "money" },
];
const ROOM_FIELDS: Field[] = [
  { name: "type", label: "Room category", placeholder: "Classic - Double" },
  { name: "label", label: "Room name or number", placeholder: "Room 101" },
  { name: "bookingId", label: "Booking ID" },
  { name: "bookedBy", label: "Booked by" },
  { name: "expiresOn", label: "Hold expires on", type: "date" },
  { name: "mealPlan", label: "Meal plan", placeholder: "EP, CP, MAP…" },
  { name: "adults", label: "Adults", type: "number" },
  { name: "kids", label: "Children", type: "number" },
  { name: "infants", label: "Infants", type: "number" },
  { name: "ratePaise", label: "Rate before tax (₹)", type: "money" },
  { name: "totalPaise", label: "Total incl. taxes (₹)", type: "money" },
  { name: "occupantNames", label: "Who is staying", type: "tags", wide: true, hint: "Names separated by commas. Guests from your list are added with Assign." },
];
const COPIES: Field = { name: "copies", label: "Number of identical rooms", type: "number" };

const roomTitle = (r: Room) => [r.type, r.label].filter(Boolean).join(" · ") || "Room";
const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
const staying = (r: Room, guests: Guest[]) => [...r.guestIds.map((id) => guests.find((g) => g.id === id)?.name ?? "Guest"), ...r.occupantNames];

type Open = { kind: "hotel"; hotel: Hotel | null } | { kind: "room"; hotelId: string; roomId?: string } | { kind: "assign"; hotelId: string; roomId: string };

export default function Hotels() {
  const q = useHotels(), guests = useGuests(), save = useSave();
  const [view, setView] = useState<"list" | "map">("list"), [open, setOpen] = useState<Open>();
  const close = () => setOpen(undefined);
  // Looked up from the live list, so a dialog sees what was just saved.
  const hotel = open && open.kind !== "hotel" ? q.rows.find((h) => h.id === open.hotelId) : undefined;
  const room = open && open.kind !== "hotel" ? hotel?.rooms.find((r) => r.id === open.roomId) : undefined;
  const where = new Map(q.rows.flatMap((h) => h.rooms.flatMap((r) => r.guestIds.map((id) => [id, { room: r, text: `${h.name} · ${roomTitle(r)}` }] as const))));
  const unassigned = guests.rows.filter((g) => g.needsAccommodation && !where.has(g.id));
  const rooms = q.rows.flatMap((h) => h.rooms.map((r) => ({ key: `${h.id}/rooms/${r.id}`, room: r, label: `${h.name} · ${roomTitle(r)}` })));

  const roomActions = (h: Hotel, r: Room) => (
    <div className="flex gap-1">
      <Button size="sm" variant="ghost" onClick={() => setOpen({ kind: "assign", hotelId: h.id, roomId: r.id })}>Assign</Button>
      <Button size="sm" variant="quiet" onClick={() => setOpen({ kind: "room", hotelId: h.id, roomId: r.id })}>Edit</Button>
    </div>
  );

  return (
    <PageLayout title="Hotels" icon={Bed} error={q.error} description="Bookings, rooms and who sleeps where" action={<Button icon={Plus} onClick={() => setOpen({ kind: "hotel", hotel: null })}>Add hotel</Button>}>
      <Loaded q={q}>
        <div className="space-y-4">
          {guests.data && (
            <Card title={`Need a room (${unassigned.length})`}>
              {unassigned.length === 0 ? <p className="text-muted">Everyone who needs a stay has a room.</p> : (
                <RowList>{unassigned.map((g) => (
                  <ListRow key={g.id} title={g.name} subtitle={[people(g.adults + g.kids), g.group].filter(Boolean).join(" · ")} trailing={
                    <Select size="sm" aria-label={`Assign ${g.name} to a room`} value="" disabled={!rooms.length}
                      onChange={(e) => { const x = rooms.find((o) => o.key === e.target.value); if (x) void save(() => send(`/hotels/${x.key}/assign`, "POST", { guestIds: [...x.room.guestIds, g.id] }), `${g.name} assigned`); }}>
                      <option value="">{rooms.length ? "Assign to room…" : "Add a room first"}</option>
                      {rooms.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                    </Select>} />
                ))}</RowList>
              )}
            </Card>
          )}
          {q.rows.length === 0 ? <EmptyState icon={Bed}>No hotels yet. Add a booking, then create rooms and assign guests.</EmptyState> : (
            <>
              <Tabs value={view} onChange={setView} items={[{ value: "list", label: "List" }, { value: "map", label: "Room map" }]} />
              <div className={cn("grid gap-4", view === "list" && "lg:grid-cols-2")}>
                {q.rows.map((h) => {
                  const roomsTotal = h.rooms.reduce((n, r) => n + r.totalPaise, 0), count = Math.max(h.roomsBooked, h.rooms.length);
                  return (
                    <Card key={h.id} title={h.name} action={<div className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => setOpen({ kind: "room", hotelId: h.id })}>Add room</Button><Button size="sm" variant="quiet" onClick={() => setOpen({ kind: "hotel", hotel: h })}>Edit</Button></div>}>
                      <p className="text-[13px]">{day(h.checkIn)} → {day(h.checkOut)} · {count} room{count === 1 ? "" : "s"}{h.confirmationNo && ` · Booking ${h.confirmationNo}`}</p>
                      {view === "list" && (
                        <>
                          {h.address && <p className="text-xs text-muted">{h.address}</p>}
                          <p className="mt-1 flex flex-wrap gap-3 text-[13px]">
                            {h.mapUrl && <a href={webHref(h.mapUrl)} target="_blank" rel="noopener noreferrer" className="text-ink underline">Map</a>}
                            {/\d{6,}/.test(h.contact) ? <a href={telHref(h.contact)} className="text-ink underline">{h.contact}</a> : <span className="text-muted">{h.contact}</span>}
                          </p>
                          <p className="num mt-3 text-[13px]">Total {inr(h.totalPaise)} · advance {inr(h.advancePaise)} · <strong>balance {inr(Math.max(0, h.totalPaise - h.advancePaise))}</strong></p>
                          {h.totalPaise > 0 && roomsTotal > h.totalPaise && <p role="alert" className="text-xs text-loss">Rooms add up to {inr(roomsTotal - h.totalPaise)} more than the hotel total.</p>}
                        </>
                      )}
                      {h.rooms.length === 0 ? <p className="mt-3 text-muted">No rooms added yet.</p> : view === "list" ? (
                        <ul className="mt-3 divide-y divide-line-soft border-t border-line">
                          {h.rooms.map((r) => (
                            <li key={r.id} className="py-2.5">
                              <div className="flex justify-between gap-3"><span className="font-medium">{roomTitle(r)}</span>{r.totalPaise > 0 && <span className="num">{inr(r.totalPaise)}</span>}</div>
                              <p className="text-xs text-muted">{[`${r.adults} adults, ${r.kids} children, ${r.infants} infants`, r.mealPlan, r.bookingId && `Booking ${r.bookingId}`, r.bookedBy && `by ${r.bookedBy}`, r.ratePaise > 0 && `rate ${inr(r.ratePaise)}`, r.expiresOn && `hold expires ${day(r.expiresOn)}`].filter(Boolean).join(" · ")}</p>
                              <div className="my-1.5 flex flex-wrap gap-1">{staying(r, guests.rows).map((n, i) => <Tag key={i}>{n}</Tag>)}</div>
                              {roomActions(h, r)}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          {h.rooms.map((r) => {
                            const names = staying(r, guests.rows), seats = Math.max(r.capacity, names.length);
                            return (
                              <li key={r.id} className="border border-line p-3">
                                <div className="flex justify-between gap-2 text-[13px]"><span className="truncate font-semibold">{roomTitle(r)}</span><span className="num text-muted">{names.length}/{seats}</span></div>
                                <ul className="my-2 space-y-1 text-xs">
                                  {names.map((n, i) => <li key={i} className="truncate bg-ink px-2 py-1 text-white">{n}</li>)}
                                  {Array.from({ length: seats - names.length }, (_, i) => <li key={`empty-${i}`} className="border border-dashed border-strong px-2 py-1 text-muted">Empty</li>)}
                                </ul>
                                {roomActions(h, r)}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </Card>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </Loaded>

      {open?.kind === "hotel" && <RecordDialog title={open.hotel ? "Edit hotel" : "Add hotel"} icon={Bed} fields={HOTEL_FIELDS} initial={open.hotel ?? { roomsBooked: 0 }} onClose={close}
        onSave={(v) => save(async () => {
          if (v.checkIn && v.checkOut && (v.checkOut as string) < (v.checkIn as string)) throw new Error("Check-out must be on or after check-in");
          await (open.hotel ? send(`/hotels/${open.hotel.id}`, "PATCH", v) : send("/hotels", "POST", v));
        }, "Hotel saved")}
        onDelete={open.hotel ? () => save(() => send(`/hotels/${open.hotel!.id}`, "DELETE"), "Hotel deleted") : undefined} deleteMessage="Its rooms and assignments are removed too." />}

      {open?.kind === "room" && hotel && <RecordDialog title={room ? "Edit room" : "Add room"} subtitle={hotel.name} icon={Bed} fields={room ? ROOM_FIELDS : [...ROOM_FIELDS, COPIES]} initial={room ?? { adults: 2, kids: 0, infants: 0, copies: 1 }} onClose={close}
        onSave={(v) => {
          const { copies, ...rest } = v;
          const body = { ...rest, capacity: Math.max(1, (v.adults as number) + (v.kids as number)) }; // infants share a bed
          return save(async () => {
            if (room) await send(`/hotels/${hotel.id}/rooms/${room.id}`, "PATCH", body);
            else for (let i = 0; i < Math.min(20, Math.max(1, copies as number)); i++) await send(`/hotels/${hotel.id}/rooms`, "POST", body);
          }, "Room saved");
        }}
        onDelete={room ? () => save(() => send(`/hotels/${hotel.id}/rooms/${room.id}`, "DELETE"), "Room deleted") : undefined} deleteMessage="Guests in it become unassigned." />}

      {open?.kind === "assign" && hotel && room && <RecordDialog title="Assign guests" subtitle={`${roomTitle(room)} · sleeps ${room.capacity}`} icon={Bed} initial={room} onClose={close}
        fields={[{ name: "guestIds", label: "Guests", type: "multi", hint: "A guest picked from another room is moved here.",
          options: [...guests.rows].sort((a, b) => Number(b.needsAccommodation) - Number(a.needsAccommodation) || a.name.localeCompare(b.name))
            .map((g) => ({ value: g.id, label: [g.name, people(g.adults + g.kids), where.get(g.id) && where.get(g.id)!.room.id !== room.id ? `in ${where.get(g.id)!.text}` : g.needsAccommodation ? "needs stay" : ""].filter(Boolean).join(" · ") })) }]}
        onSave={(v) => save(() => send(`/hotels/${hotel.id}/rooms/${room.id}/assign`, "POST", v), "Room updated")} />}
    </PageLayout>
  );
}
