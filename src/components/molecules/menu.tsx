"use client";

import { useEffect, useRef, useState } from "react";
import { DotsThree, type Icon } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";
import { Button } from "../atoms";

export type MenuItem = { label: string; icon?: Icon; onSelect: () => void; disabled?: boolean; danger?: boolean; checked?: boolean };

/** A button that opens a short list of actions, for what should not be on the page all the time. An item with checked set is a toggle and keeps the list open. */
export function Menu({ items, label = "More actions", icon = DotsThree, text }: { items: MenuItem[]; label?: string; icon?: Icon; text?: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLButtonElement>('[role^="menuitem"]:not(:disabled)')?.focus();
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const close = () => { setOpen(false); box.current?.querySelector("button")?.focus(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (!open) return;
    if (e.key === "Escape") { e.stopPropagation(); close(); return; }
    if (e.key === "Tab") { setOpen(false); return; }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const all = [...box.current!.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]:not(:disabled)')];
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    all[(i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus();
  };
  return (
    <div ref={box} className="relative" onKeyDown={onKey}>
      <Button variant="ghost" size={text ? "sm" : "icon"} icon={icon} aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{text}</Button>
      {open && (
        <ul role="menu" className="absolute right-0 top-full z-40 mt-1 w-max min-w-[13rem] rounded-md border border-line bg-surface py-1 shadow-[0_8px_24px_rgba(0,0,0,.12)]">
          {items.map((i) => (
            <li key={i.label} role="none">
              <button type="button" role={i.checked === undefined ? "menuitem" : "menuitemcheckbox"} aria-checked={i.checked} disabled={i.disabled}
                onClick={() => { if (i.checked === undefined) close(); i.onSelect(); }}
                className={cn("flex min-h-9 w-full items-center gap-2.5 px-3 text-left text-[13px] hover:bg-hover focus:bg-hover disabled:pointer-events-none disabled:opacity-40", i.danger ? "text-loss" : "text-sub")}>
                {i.checked !== undefined && <input type="checkbox" readOnly tabIndex={-1} checked={i.checked} className="pointer-events-none size-3.5 accent-[#1c1c1b]" />}
                {i.icon && <i.icon size={14} />}
                {i.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
