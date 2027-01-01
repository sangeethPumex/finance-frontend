"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { CaretDown, CaretRight, CaretUp, Columns, Plus, Trash } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";
import { inr } from "@/lib/money";
import { BUCKETS, amountPatch, concerns, accountLabel, frequency, hasEnded, lineProblem, shareOf, vendorPatch, type Account, type Bucket, type Line, type Row, type Vendor, type Who } from "@/lib/budget-plan";
import type { Category } from "@/lib/api";
import { Button, Input, RupeeInput, Select } from "../atoms";
import { EmptyState, Menu, Tabs } from "../molecules";

type ColKey = "name" | "owner" | "frequency" | "group" | "category" | "vendor" | "account" | "payment" | "original" | "planned";
type Layout = "grouped" | "sheet";
type Cell = { id: string; col: ColKey };

const COLUMNS: { key: ColKey; label: string; right?: boolean }[] = [
  { key: "name", label: "Item" }, { key: "owner", label: "Owner" }, { key: "frequency", label: "Frequency" }, { key: "group", label: "Group" },
  { key: "category", label: "Category" }, { key: "vendor", label: "Vendor" }, { key: "account", label: "Paid from" }, { key: "payment", label: "Paid by" }, { key: "original", label: "First finalised", right: true }, { key: "planned", label: "Planned", right: true },
];
const EDITABLE = new Set<ColKey>(["name", "owner", "group", "category", "vendor", "account", "planned"]);
const HIDDEN_AT_FIRST: ColKey[] = ["payment", "original"];
const STORE = "budget.hiddenColumns";

/** The columns a person has turned off, remembered on this device. */
function useHidden() {
  const [hidden, setHidden] = useState<Set<ColKey>>(new Set(HIDDEN_AT_FIRST));
  useEffect(() => {
    try { const s = localStorage.getItem(STORE); if (s) setHidden(new Set(JSON.parse(s) as ColKey[])); } catch { /* storage blocked: the defaults stay */ }
  }, []);
  const toggle = (k: ColKey) => setHidden((h) => {
    const n = new Set(h);
    if (!n.delete(k)) n.add(k);
    try { localStorage.setItem(STORE, JSON.stringify([...n])); } catch { /* not remembered */ }
    return n;
  });
  return [hidden, toggle] as const;
}

/**
 * The plan as a ledger: compact rows that open a drawer, edited in place by double-click (or Enter), with arrow keys to move between
 * cells and Tab to carry on editing. Grouped shows collapsible groups; Spreadsheet is one flat, sortable list.
 */
export function BudgetTable({ rows, names, cats, vendors, accounts, who, readOnly, baseline, full, onEdit, onOpen, onAdd, onDelete }: {
  rows: Row[]; names: [string, string]; cats: Category[]; vendors: Vendor[]; accounts: Account[]; who: Who; readOnly: boolean; full: boolean;
  /** What each line was at first finalise, by line id; null before any. */
  baseline: Map<string, number> | null;
  onEdit: (id: string, patch: Partial<Line>) => void; onOpen: (id: string) => void; onAdd: (bucket?: Bucket) => void; onDelete: (lines: Line[]) => void;
}) {
  const [layout, setLayout] = useState<Layout>("grouped");
  const [owner, setOwner] = useState<"all" | Line["owner"]>("all");
  const [sort, setSort] = useState<{ col: ColKey; dir: 1 | -1 } | null>(null);
  const [closed, setClosed] = useState<Set<Bucket>>(new Set());
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Cell | null>(null);
  const [hidden, toggle] = useHidden();
  const table = useRef<HTMLTableElement>(null);
  const opening = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(opening.current), []);
  useEffect(() => { if (readOnly) { setEditing(null); setPicked(new Set()); } }, [readOnly]);

  const catName = useMemo(() => new Map(cats.map((c) => [c.id, c.name])), [cats]);
  const vendorName = useMemo(() => new Map(vendors.map((v) => [v.id, v.name])), [vendors]);
  const accountName = useMemo(() => new Map(accounts.map((a) => [a.id, accountLabel(a)])), [accounts]);
  const ownerName = (o: Line["owner"]) => (o === "shared" ? "Shared" : names[o === "a" ? 0 : 1]);
  const groupOf = (b: Bucket) => BUCKETS.find((g) => g.key === b)!;
  const cols = COLUMNS.filter((c) => (c.key === "name" || c.key === "planned" || !hidden.has(c.key)) && (c.key !== "group" || layout === "sheet") && (c.key !== "original" || baseline));

  const value = (r: Row, col: ColKey): string | number => {
    switch (col) {
      case "name": return r.line.name.toLowerCase();
      case "owner": return ownerName(r.line.owner);
      case "frequency": return frequency(r.line);
      case "group": return BUCKETS.findIndex((g) => g.key === r.line.bucket);
      case "category": return (r.line.category_id && catName.get(r.line.category_id)) || "";
      case "vendor": return (r.line.vendor_id && vendorName.get(r.line.vendor_id)) || "";
      case "account": return (r.line.account_id && accountName.get(r.line.account_id)) || "";
      case "payment": return r.line.on_card ? "Card" : "Bank";
      case "original": return baseline?.get(r.line.id) ?? 0;
      case "planned": return shareOf(r, who);
    }
  };
  const order = (list: Row[]) => (sort ? [...list].sort((x, y) => { const a = value(x, sort.col), b = value(y, sort.col); return (typeof a === "number" ? a - (b as number) : a.localeCompare(b as string)) * sort.dir; }) : list);
  const shown = rows.filter((r) => concerns(r.line, who) && (owner === "all" || r.line.owner === owner));
  const sections = layout === "grouped"
    ? BUCKETS.map((g) => ({ group: g, rows: order(shown.filter((r) => r.line.bucket === g.key)) }))
    : [{ group: null, rows: order(shown) }];
  // The rows on screen, top to bottom: what the arrow keys and select-all work over.
  const visible = sections.flatMap((s) => (s.group && closed.has(s.group.key) ? [] : s.rows));
  const chosen = shown.filter((r) => picked.has(r.line.id)).map((r) => r.line);
  const total = shown.reduce((a, r) => a + shareOf(r, who), 0);

  // A person's view shows their share, so a shared amount is changed in the drawer, where both shares are in front of you.
  const canEdit = (r: Row, col: ColKey) => !readOnly && EDITABLE.has(col) && !(col === "planned" && ((who !== "household" && r.line.owner === "shared") || hasEnded(r.line, r.month)));

  const cellEl = (c: Cell) => table.current?.querySelector<HTMLElement>(`[data-row="${c.id}"][data-col="${c.col}"]`);
  const focusCell = (c: Cell) => requestAnimationFrame(() => cellEl(c)?.focus());
  /** Ends editing; step says where to go next: down a row, or along to the next or previous editable cell. */
  const leave = (at: Cell, step?: "down" | "next" | "prev" | "stay") => {
    setEditing(null);
    if (!step) return;
    let i = visible.findIndex((r) => r.line.id === at.id);
    const editable = cols.filter((c) => EDITABLE.has(c.key)).map((c) => c.key);
    let j = editable.indexOf(at.col);
    if (step === "stay") return void focusCell(at);
    if (step === "down") return void focusCell({ id: visible[Math.min(i + 1, visible.length - 1)].line.id, col: at.col });
    // Walk on until a cell that can be edited, or stop at the end of the table.
    for (;;) {
      j += step === "next" ? 1 : -1;
      if (j >= editable.length) { j = 0; i++; }
      if (j < 0) { j = editable.length - 1; i--; }
      if (i < 0 || i >= visible.length) return void focusCell(at);
      if (canEdit(visible[i], editable[j])) return setEditing({ id: visible[i].line.id, col: editable[j] });
    }
  };

  const onKey = (e: React.KeyboardEvent, r: Row, col: ColKey) => {
    if (e.target !== e.currentTarget) return; // keys inside an editor are its own
    if (e.key === "Enter" || e.key === "F2") { e.preventDefault(); if (canEdit(r, col)) setEditing({ id: r.line.id, col }); else onOpen(r.line.id); return; }
    const dy = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0, dx = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    const i = visible.findIndex((x) => x.line.id === r.line.id), j = cols.findIndex((c) => c.key === col);
    const to = visible[i + dy], at = cols[j + dx];
    if (to && at) cellEl({ id: to.line.id, col: at.key })?.focus();
  };

  // A double-click edits, so a single click waits a moment before opening the drawer.
  const click = (e: React.MouseEvent, id: string) => {
    const at = e.target as HTMLElement;
    // A dropdown's list is drawn outside the row, yet React still passes its clicks up to the row.
    if (!e.currentTarget.contains(at) || at.closest("button, input, a, label, [data-editing]")) return;
    clearTimeout(opening.current);
    if (readOnly) return onOpen(id);
    if (e.detail === 1) opening.current = setTimeout(() => onOpen(id), 250);
  };
  const edit = (c: Cell) => { clearTimeout(opening.current); setEditing(c); };

  const flip = (b: Bucket) => setClosed((s) => { const n = new Set(s); if (!n.delete(b)) n.add(b); return n; });
  const pick = (ids: string[], on: boolean) => setPicked((s) => { const n = new Set(s); for (const id of ids) if (on) n.add(id); else n.delete(id); return n; });
  const sortBy = (col: ColKey) => setSort((s) => (s?.col !== col ? { col, dir: 1 } : s.dir === 1 ? { col, dir: -1 } : null));

  const show = (r: Row, col: ColKey) => {
    const l = r.line;
    if (col === "name") {
      const problem = lineProblem(l);
      return (
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium text-ink">{l.name || "Unnamed line"}</span>
          {problem && <span className="shrink-0 text-[11px] text-loss" role="alert">{problem}</span>}
        </span>
      );
    }
    if (col === "planned") {
      const v = shareOf(r, who);
      return (
        <span className="num font-semibold text-ink">
          {inr(v)}
          {who !== "household" && v !== r.range.expected_paise && <span className="ml-1.5 text-[11px] font-normal text-faint">of {inr(r.range.expected_paise)}</span>}
        </span>
      );
    }
    if (col === "original") { const v = baseline?.get(l.id); return <span className="num text-muted">{v === undefined ? "new" : inr(v)}</span>; }
    if (col === "group") return groupOf(l.bucket).label;
    return value(r, col) || <span className="text-faint">—</span>;
  };

  const span = cols.length + (readOnly ? 1 : 2); // the columns, the open button and the checkbox
  const adds = !readOnly && !full;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Tabs value={layout} onChange={setLayout} items={[{ value: "grouped", label: "Grouped" }, { value: "sheet", label: "Spreadsheet" }]} />
        <div className="w-40">
          <Select size="sm" value={owner} aria-label="Filter by owner" onChange={(e) => setOwner(e.target.value as typeof owner)}>
            <option value="all">All owners</option>
            <option value="shared">Shared only</option>
            <option value="a">{names[0]} only</option>
            <option value="b">{names[1]} only</option>
          </Select>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <div className="hidden md:block">
            <Menu label="Choose columns" icon={Columns} text="Columns"
              items={COLUMNS.filter((c) => c.key !== "name" && c.key !== "planned" && (c.key !== "group" || layout === "sheet") && (c.key !== "original" || baseline))
                .map((c) => ({ label: c.label, checked: !hidden.has(c.key), onSelect: () => toggle(c.key) }))} />
          </div>
          {adds && <Button size="sm" icon={Plus} onClick={() => onAdd()}>Add allocation</Button>}
        </div>
      </div>

      {chosen.length > 0 && !readOnly && (
        <div className="flex flex-wrap items-center gap-2 border border-ink bg-surface px-3 py-2 text-[13px]" role="region" aria-label="Edit selected">
          <b>{chosen.length} selected</b>
          <div className="w-36">
            <Select size="sm" value="" aria-label="Set owner of selected" onChange={(e) => { for (const l of chosen) onEdit(l.id, { owner: e.target.value as Line["owner"] }); }}>
              <option value="" disabled>Set owner</option>
              <option value="shared">Shared</option>
              <option value="a">{names[0]}</option>
              <option value="b">{names[1]}</option>
            </Select>
          </div>
          <div className="w-40">
            <Select size="sm" value="" aria-label="Move selected to group" onChange={(e) => { for (const l of chosen) onEdit(l.id, { bucket: e.target.value as Bucket }); }}>
              <option value="" disabled>Move to group</option>
              {BUCKETS.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
            </Select>
          </div>
          <Button variant="ghost" size="sm" icon={Trash} onClick={() => onDelete(chosen)}>Delete</Button>
          <Button variant="quiet" size="sm" onClick={() => setPicked(new Set())}>Clear</Button>
        </div>
      )}

      {rows.length === 0 ? <div className="border border-line bg-surface"><EmptyState>No allocations yet.</EmptyState></div> : (
        <>
          {/* Phone: one compact row each; everything is edited in the drawer. */}
          <div className="border border-line bg-surface md:hidden">
            {sections.map(({ group, rows: list }) => (group && !list.length && !adds) ? null : (
              <div key={group?.key ?? "all"}>
                {group && (
                  <div className="flex items-center justify-between gap-2 border-b border-line bg-tint px-3">
                    <button type="button" aria-expanded={!closed.has(group.key)} onClick={() => flip(group.key)} className="flex min-h-10 flex-1 items-center gap-2 text-left">
                      {closed.has(group.key) ? <CaretRight size={12} weight="bold" /> : <CaretDown size={12} weight="bold" />}
                      <span className="eyebrow">{group.label}</span>
                    </button>
                    <span className="num text-[13px] font-semibold">{inr(list.reduce((a, r) => a + shareOf(r, who), 0))}</span>
                    {adds && <Button variant="quiet" size="icon" icon={Plus} aria-label={`Add to ${group.label}`} onClick={() => onAdd(group.key)} />}
                  </div>
                )}
                {!(group && closed.has(group.key)) && list.map((r) => (
                  <button key={r.line.id} type="button" onClick={() => onOpen(r.line.id)} className="flex w-full items-center justify-between gap-3 border-b border-line-soft px-3 py-2 text-left text-[13px]">
                    <span className="min-w-0">
                      {show(r, "name")}
                      <span className="block truncate text-[11px] text-muted">{ownerName(r.line.owner)} · {frequency(r.line)}</span>
                    </span>
                    <span className="shrink-0">{show(r, "planned")}</span>
                  </button>
                ))}
              </div>
            ))}
            <div className="flex justify-between gap-3 px-3 py-3 text-[13px] font-semibold"><span>Total allocated</span><span className="num">{inr(total)}</span></div>
          </div>

          <div className="hidden max-h-[72vh] overflow-auto border border-line bg-surface md:block">
            <table ref={table} className="w-full text-left text-[13px] text-sub">
              <thead className="sticky top-0 z-10 bg-subtle shadow-[0_1px_0_var(--color-line)]">
                <tr>
                  {!readOnly && (
                    <th className="w-10 px-3 py-2">
                      <input type="checkbox" aria-label="Select all shown" className="size-4 accent-[#1c1c1b]" checked={visible.length > 0 && visible.every((r) => picked.has(r.line.id))}
                        onChange={(e) => pick(visible.map((r) => r.line.id), e.target.checked)} />
                    </th>
                  )}
                  {cols.map((c) => (
                    <th key={c.key} aria-sort={sort?.col === c.key ? (sort.dir === 1 ? "ascending" : "descending") : undefined} className={cn("whitespace-nowrap px-3 py-2 font-medium text-muted", c.right && "text-right")}>
                      <button type="button" onClick={() => sortBy(c.key)} className="inline-flex items-center gap-1 hover:text-ink">
                        {c.label}
                        {sort?.col === c.key && (sort.dir === 1 ? <CaretUp size={12} weight="bold" /> : <CaretDown size={12} weight="bold" />)}
                      </button>
                    </th>
                  ))}
                  <th className="w-10"><span className="sr-only">Details</span></th>
                </tr>
              </thead>
              <tbody>
                {sections.map(({ group, rows: list }) => (
                  <Fragment key={group?.key ?? "all"}>
                    {group && (list.length > 0 || adds) && (
                      <tr className="border-b border-line bg-tint">
                        <td colSpan={span} className="px-3 py-1">
                          <div className="flex items-center gap-2">
                            <button type="button" aria-expanded={!closed.has(group.key)} onClick={() => flip(group.key)} className="flex min-h-8 items-center gap-2 text-left" title={group.hint || undefined}>
                              {closed.has(group.key) ? <CaretRight size={12} weight="bold" /> : <CaretDown size={12} weight="bold" />}
                              <span className="eyebrow">{group.label}</span>
                              <span className="text-[11px] text-faint">{list.length}</span>
                            </button>
                            <span className="num ml-auto font-semibold text-ink">{inr(list.reduce((a, r) => a + shareOf(r, who), 0))}</span>
                            {adds ? <Button variant="quiet" size="icon" icon={Plus} aria-label={`Add to ${group.label}`} onClick={() => onAdd(group.key)} /> : <span className="w-8" />}
                          </div>
                        </td>
                      </tr>
                    )}
                    {!(group && closed.has(group.key)) && list.map((r) => (
                      <tr key={r.line.id} onClick={(e) => click(e, r.line.id)} className={cn("h-12 cursor-pointer border-b border-line-soft hover:bg-hover", picked.has(r.line.id) && "bg-hover")}>
                        {!readOnly && (
                          <td className="px-3" onClick={(e) => e.stopPropagation()}>
                            <input type="checkbox" aria-label={`Select ${r.line.name}`} checked={picked.has(r.line.id)} onChange={(e) => pick([r.line.id], e.target.checked)} className="size-4 accent-[#1c1c1b]" />
                          </td>
                        )}
                        {cols.map((c) => {
                          const on = editing?.id === r.line.id && editing.col === c.key;
                          return (
                            <td key={c.key} data-row={r.line.id} data-col={c.key} data-editing={on || undefined} tabIndex={on ? -1 : 0}
                              onKeyDown={(e) => onKey(e, r, c.key)} onDoubleClick={() => canEdit(r, c.key) && edit({ id: r.line.id, col: c.key })}
                              className={cn("px-3 focus:outline focus:outline-2 focus:-outline-offset-2 focus:outline-ink", c.right && "text-right", c.key === "name" ? "max-w-[18rem]" : "whitespace-nowrap", on && "p-1")}>
                              {on ? <CellEditor row={r} col={c.key} names={names} cats={cats} vendors={vendors} accounts={accounts} onEdit={(p) => onEdit(r.line.id, p)} onLeave={(step) => leave(editing, step)} /> : show(r, c.key)}
                            </td>
                          );
                        })}
                        <td className="pr-2 text-right">
                          <Button variant="quiet" size="icon" icon={CaretRight} aria-label={`Open ${r.line.name}`} onClick={() => onOpen(r.line.id)} />
                        </td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
              <tfoot className="sticky bottom-0 bg-subtle shadow-[0_-1px_0_var(--color-line)]">
                <tr className="font-semibold text-ink">
                  <td colSpan={span - 2} className="px-3 py-2.5">{owner === "all" ? "Total allocated" : "Total shown"}</td>
                  <td className="num px-3 text-right">{inr(total)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
          {!readOnly && <p className="hidden text-[12px] text-muted md:block">Double-click a cell to edit it, or use the arrow keys and Enter. Click a row for everything else.</p>}
        </>
      )}
    </div>
  );
}

/** The field that replaces a cell while it is edited. Enter keeps and moves down, Tab keeps and moves along, Escape puts it back. */
function CellEditor({ row, col, names, cats, vendors, accounts, onEdit, onLeave }: {
  row: Row; col: ColKey; names: [string, string]; cats: Category[]; vendors: Vendor[]; accounts: Account[];
  onEdit: (patch: Partial<Line>) => void; onLeave: (step?: "down" | "next" | "prev" | "stay") => void;
}) {
  const l = row.line;
  const start = col === "planned" ? row.range.expected_paise : 0;
  const [text, setText] = useState(l.name);
  const [paise, setPaise] = useState(start);
  const box = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const list = col === "owner" || col === "group" || col === "category" || col === "vendor" || col === "account";

  useEffect(() => {
    const input = box.current?.querySelector("input:not([aria-hidden])") as HTMLInputElement | null;
    if (!list) { input?.focus(); input?.select(); return; }
    const button = box.current?.querySelector("button");
    button?.focus();
    button?.click(); // opens the choices straight away
  }, [list]);

  const finish = (keep: boolean, step?: "down" | "next" | "prev" | "stay") => {
    if (done.current) return;
    done.current = true;
    if (keep && col === "name" && text.trim() && text !== l.name) onEdit({ name: text });
    if (keep && col === "planned" && paise !== start) onEdit(amountPatch(l, row.month, paise));
    onLeave(step);
  };

  // A list's choices are drawn outside this cell, so "clicked away" is a press that lands in neither.
  useEffect(() => {
    if (!list) return;
    const away = (e: Event) => { const t = e.target as Element; if (!box.current?.contains(t) && !t.closest?.('[role="listbox"]')) finish(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  });

  const onKeyDownCapture = (e: React.KeyboardEvent) => {
    if (e.key === "Tab") { e.preventDefault(); e.stopPropagation(); finish(true, e.shiftKey ? "prev" : "next"); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(false, "stay"); }
    else if (e.key === "Enter" && !list) { e.preventDefault(); finish(true, "down"); }
  };
  const choose = (patch: Partial<Line>) => { onEdit(patch); finish(true, "stay"); };

  return (
    <div ref={box} onKeyDownCapture={onKeyDownCapture} onBlur={(e) => { if (!list && !e.currentTarget.contains(e.relatedTarget)) finish(true); }}>
      {col === "name" && <Input size="sm" value={text} maxLength={80} aria-label="Line name" onChange={(e) => setText(e.target.value)} className="w-full" />}
      {col === "planned" && <RupeeInput paise={paise} aria-label="Planned amount" onPaise={setPaise} className="ml-auto w-32" />}
      {col === "owner" && (
        <Select size="sm" value={l.owner} aria-label="Owner" onChange={(e) => choose({ owner: e.target.value as Line["owner"] })}>
          <option value="shared">Shared</option>
          <option value="a">{names[0]}</option>
          <option value="b">{names[1]}</option>
        </Select>
      )}
      {col === "group" && (
        <Select size="sm" value={l.bucket} aria-label="Group" onChange={(e) => choose({ bucket: e.target.value as Bucket })}>
          {BUCKETS.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
        </Select>
      )}
      {col === "category" && (
        <Select size="sm" searchable value={l.category_id ?? ""} aria-label="Category" onChange={(e) => choose({ category_id: e.target.value || null })}>
          <option value="">No category</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      )}
      {col === "vendor" && (
        <Select size="sm" searchable value={l.vendor_id ?? ""} aria-label="Vendor" onChange={(e) => choose(vendorPatch(l, vendors, e.target.value))}>
          <option value="">No vendor</option>
          {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </Select>
      )}
      {col === "account" && (
        <Select size="sm" value={l.account_id ?? ""} aria-label="Paid from" onChange={(e) => choose({ account_id: e.target.value || null })}>
          <option value="">Not assigned</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{accountLabel(a)}</option>)}
        </Select>
      )}
    </div>
  );
}
