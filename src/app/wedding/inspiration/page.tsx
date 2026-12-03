"use client";

import { Heart, Image as ImageIcon, Plus } from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "@/components/atoms";
import { EmptyState, Tag } from "@/components/molecules";
import { FilterSelect, Loaded, RecordDialog, SearchBox } from "@/components/organisms";
import { PageLayout } from "@/components/templates";
import { EVENTS, matches, send, useInspo, useSave, webHref, type Inspo } from "@/lib/planner";
import type { Field } from "@/lib/planner-form";

const FIELDS: Field[] = [
  { name: "url", label: "Link", placeholder: "https://…", wide: true, hint: "A missing title or image is fetched from the link when you save" },
  { name: "title", label: "Title" },
  { name: "imageUrl", label: "Image link" },
  { name: "tags", label: "Tags", type: "tags", placeholder: "decor, outfit", wide: true },
  { name: "event", label: "Event", type: "select", nullable: true, options: EVENTS },
  { name: "favourite", label: "Favourite", type: "checkbox" },
  { name: "notes", label: "Notes", type: "textarea" },
];

async function saveInspo(v: Record<string, unknown>, id?: string) {
  const body = { ...v };
  if (body.url && (!body.title || !body.imageUrl)) {
    // A link without a preview is still worth saving.
    const found = await send<{ title: string; imageUrl: string }>("/inspo/preview", "POST", { url: webHref(body.url as string) }).catch(() => null);
    body.title ||= found?.title ?? "";
    body.imageUrl ||= found?.imageUrl ?? "";
  }
  if (!body.title) throw new Error("Add a title");
  await (id ? send(`/inspo/${id}`, "PATCH", body) : send("/inspo", "POST", body));
}

export default function Inspiration() {
  const q = useInspo(), save = useSave();
  const [search, setSearch] = useState(""), [tag, setTag] = useState(""), [favs, setFavs] = useState(false);
  const [editing, setEditing] = useState<{ item: Inspo | null }>();
  const tags = [...new Set(q.rows.flatMap((i) => i.tags))].sort();
  const rows = q.rows.filter((i) => matches(search, i.title, i.notes, ...i.tags) && (!tag || i.tags.includes(tag)) && (!favs || i.favourite));
  return (
    <PageLayout title="Inspiration" icon={ImageIcon} error={q.error} description="Ideas worth saving" action={<Button icon={Plus} onClick={() => setEditing({ item: null })}>Add inspiration</Button>}>
      <Loaded q={q}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <SearchBox value={search} onChange={setSearch} placeholder="Search inspiration" />
          <FilterSelect label="Tag" all="All tags" value={tag} onChange={setTag} options={tags.map((t) => ({ value: t, label: t }))} />
          <Button variant={favs ? "solid" : "ghost"} icon={Heart} aria-pressed={favs} onClick={() => setFavs(!favs)}>Favourites</Button>
        </div>
        {rows.length === 0 ? <EmptyState icon={ImageIcon}>{q.rows.length ? "Nothing matches." : "Start your board: save links and images for decor, outfits, makeup and more."}</EmptyState> : (
          <ul className="columns-2 gap-4 lg:columns-4">
            {rows.map((i) => (
              <li key={i.id} className="relative mb-4 break-inside-avoid border border-line bg-surface">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {i.imageUrl ? <img src={i.imageUrl} alt={i.title} loading="lazy" referrerPolicy="no-referrer" className="aspect-square w-full bg-tint object-cover" /> : <div className="grid aspect-square place-items-center bg-tint text-muted"><ImageIcon size={24} /></div>}
                <button type="button" aria-pressed={i.favourite} aria-label={`${i.favourite ? "Remove" : "Add"} ${i.title} ${i.favourite ? "from" : "to"} favourites`} className="absolute right-2 top-2 grid size-9 place-items-center bg-surface text-ink" onClick={() => save(() => send(`/inspo/${i.id}`, "PATCH", { favourite: !i.favourite }))}><Heart size={18} weight={i.favourite ? "fill" : "regular"} /></button>
                <div className="space-y-1.5 p-3">
                  <button type="button" className="block text-left font-semibold text-ink hover:underline" onClick={() => setEditing({ item: i })}>{i.title}</button>
                  {i.notes && <p className="line-clamp-2 text-xs text-muted">{i.notes}</p>}
                  <div className="flex flex-wrap gap-1">{i.tags.map((t) => <Tag key={t}>{t}</Tag>)}</div>
                  {i.url && <a href={webHref(i.url)} target="_blank" rel="noopener noreferrer" className="text-xs text-ink underline">Open link</a>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Loaded>
      {editing && <RecordDialog title={editing.item ? "Edit inspiration" : "Add inspiration"} icon={ImageIcon} fields={FIELDS} initial={editing.item ?? {}} onClose={() => setEditing(undefined)}
        onSave={(v) => save(() => saveInspo(v, editing.item?.id), "Saved to your board")}
        onDelete={editing.item ? () => save(() => send(`/inspo/${editing.item!.id}`, "DELETE"), "Removed") : undefined} />}
    </PageLayout>
  );
}
