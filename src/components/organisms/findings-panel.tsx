"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowsClockwise, Sparkle } from "@phosphor-icons/react";
import { api, useAct, useCategories } from "@/lib/api";
import { cn } from "@/lib/cn";
import { type Finding, FINDING_KEYS, useFindings } from "@/lib/findings";
import { Button, Input, Select } from "../atoms";
import { Card } from "../molecules";

/** Pages that show their own findings. Copilot shows the briefing and everything; the dashboard puts the urgent ones in its briefing. */
const EVERYTHING = ["/copilot"];
const PAGES = ["/transactions", "/vendors", "/accounts", "/cards", "/budgets", "/mandates", "/emis", "/owed", "/portfolio"];
export const AFFECTED = [...FINDING_KEYS, "vendors", "transactions", "mandates", "mandate-suggestions", "copilot", "copilot-nudges"];
const FIRST = 2;

const LABEL = { issue: "Issue", prediction: "Prediction", recommendation: "Suggestion", question: "Question" };

/** What the app noticed on its own, above the page it concerns. Nothing to say, nothing shown. */
export function FindingsPanel() {
  const path = usePathname();
  const everything = EVERYTHING.includes(path), page = path.slice(1);
  const shown = everything || PAGES.includes(path);
  const { data } = useFindings(shown);
  const [all, setAll] = useState(false);
  const act = useAct(AFFECTED);
  // The saved replies exist only in the browser: a page that hydrates late would otherwise differ from the server's HTML.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || !shown || !data) return null;

  const items = everything ? data.items : data.items.filter((f) => f.pages.includes(page));
  const checked = data.checked.filter((f) => everything || f.pages.includes(page));
  const brief = everything ? data.brief : "";
  // Copilot keeps the card even when empty, so there is always a way to ask for a fresh look.
  if (!items.length && !checked.length && !brief && path !== "/copilot") return null;
  const limit = path === "/copilot" ? items.length : FIRST;

  return (
    <Card title="Catalyst noticed" icon={Sparkle} className="mb-5" action={(
      <Button size="sm" variant="quiet" icon={ArrowsClockwise} onClick={() => act(() => api("/findings/refresh", { method: "POST" }), { ok: "Checking. New findings show up within a few minutes." })}>Check again</Button>
    )}>
      {brief && <p className="mb-3 text-[14px] leading-relaxed text-ink">{brief}</p>}
      {items.length === 0 && !brief && <p className="text-[13px] text-muted">Nothing needs you right now.</p>}
      <div className="space-y-2">
        {items.slice(0, all ? items.length : limit).map((f) => <FindingRow key={f.id} f={f} path={path} />)}
      </div>
      {items.length > limit && <Button size="sm" variant="quiet" className="mt-2" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show ${items.length - limit} more`}</Button>}
      {checked.map((f) => <p key={f.id} className="mt-2 text-[12px] text-muted">{f.title}: {f.outcome}</p>)}
    </Card>
  );
}

export function FindingRow({ f, path }: { f: Finding; path: string }) {
  const act = useAct(AFFECTED);
  const send = (body: { action: "accept" | "done" | "dismiss"; category_id?: string; name?: string }, ok?: string) =>
    act(() => api(`/findings/${f.id}`, { method: "POST", body }), { ok });
  const ask = `/ai?q=${encodeURIComponent(`${f.title} ${f.body} What should I do?`)}`;
  return (
    <div className={cn("border-l-[3px] bg-tint px-4 py-3", { good: "border-gain", warn: "border-warn", bad: "border-loss", info: "border-info" }[f.tone])}>
      <p className="text-[14px] font-semibold text-ink"><span className="mr-2 text-[11px] font-medium uppercase tracking-wide text-muted">{LABEL[f.type]}</span>{f.title}</p>
      <p className="mt-0.5 text-[13px] text-sub">{f.body}</p>
      {f.ai_note && <p className="mt-1 flex gap-1.5 text-[13px] text-ink"><Sparkle size={13} weight="fill" className="mt-0.5 shrink-0" aria-label="AI" />{f.ai_note}</p>}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {f.action.kind === "link_payee" && (f.action.vendor_id
          ? <Button size="sm" onClick={() => send({ action: "accept" }, `Filed under ${f.action.name}`)}>Yes, it is {f.action.name}</Button>
          : <FilePayee f={f} onSave={(category_id, name) => send({ action: "accept", category_id, name }, "Vendor saved")} />)}
        {f.action.kind === "create_mandate" && <Button size="sm" onClick={() => send({ action: "accept" }, "Added to mandates")}>Track it</Button>}
        {f.href && f.href !== path && <Link href={f.href} className="inline-flex h-10 items-center px-2 text-xs font-medium text-ink underline md:h-8">Open</Link>}
        <Link href={ask} className="inline-flex h-10 items-center px-2 text-xs font-medium text-ink underline md:h-8">Ask AI</Link>
        {f.type !== "question" && <Button size="sm" variant="ghost" onClick={() => send({ action: "done" })}>Done</Button>}
        <Button size="sm" variant="quiet" onClick={() => send({ action: "dismiss" })}>Dismiss</Button>
      </div>
    </div>
  );
}

/** Name the payee and file it: the model's guess is preselected, the user decides. */
function FilePayee({ f, onSave }: { f: Finding; onSave: (categoryId: string, name: string) => void }) {
  const categories = useCategories().data ?? [];
  const [picked, setPicked] = useState("");
  const [name, setName] = useState(f.action.name ?? "");
  const category = picked || f.action.category_id || "";
  return (
    <>
      <Input size="sm" aria-label="Vendor name" value={name} onChange={(e) => setName(e.target.value)} className="w-44" />
      <Select size="sm" searchable aria-label="Category" value={category} onChange={(e) => setPicked(e.target.value)} className="min-w-40">
        <option value="">Pick a category</option>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </Select>
      <Button size="sm" disabled={!category || !name.trim()} onClick={() => onSave(category, name.trim())}>Save</Button>
    </>
  );
}
