"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CaretLeft, CaretRight, MagicWand, PencilSimple, Trash, UsersThree } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Badge, Button, RupeeInput } from "@/components/atoms";
import { Card, EmptyState, FormField, Modal, PanelSkeleton, StatSkeleton } from "@/components/molecules";
import { BudgetHouseholdForm, BudgetLines, BudgetSummary, useDialogs, type HouseholdDraft } from "@/components/organisms";
import { PageLayout } from "@/components/templates";
import type { Category } from "@/lib/api";
import { currentMonth, fill, lineBody, lineProblem, monthLabel, shiftMonth, type Bucket, type Household, type Line, type Plan, type PlanDetail } from "@/lib/budget-plan";
import * as server from "@/lib/budget-plan-api";

const SAVE_DELAY = 600; // ms after the last keystroke
const msg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const names = (h: Household): [string, string] => [h.members.find((m) => m.slot === "a")?.name ?? "A", h.members.find((m) => m.slot === "b")?.name ?? "B"];

export default function BudgetPlanner() {
  const [month, setMonth] = useState<string | null>(null);
  const [household, setHousehold] = useState<Household | null | undefined>(undefined); // undefined: loading, null: not set up
  const [detail, setDetail] = useState<PlanDetail | null | undefined>(undefined); // undefined: loading, null: no plan this month
  const [error, setError] = useState<unknown>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<unknown>(null);

  useEffect(() => { setMonth(currentMonth()); }, []); // after mount, so server and browser agree on the first frame
  useEffect(() => { server.getHousehold().then(setHousehold, (e) => { setError(e); setHousehold(null); }); }, []);
  const ready = !!household; // the plan reloads when the household first exists, not each time its names are edited
  useEffect(() => {
    if (!month || !ready) return;
    let live = true;
    setDetail(undefined);
    setError(null);
    server.getPlan(month).then((d) => live && setDetail(d), (e) => { if (live) { setError(e); setDetail(null); } });
    return () => { live = false; };
  }, [month, ready]);

  const saveHousehold = async (d: HouseholdDraft) => {
    setSaving(true);
    setFormError(null);
    try {
      const keep = household?.members ?? [];
      const link = (slot: "a" | "b") => keep.find((m) => m.slot === slot)?.linked_user_id ?? null;
      setHousehold(await server.saveHousehold({
        name: d.name, default_split: household?.default_split ?? "equal", default_split_a_bp: household?.default_split_a_bp ?? 5000,
        members: [{ slot: "a", name: d.a, linked_user_id: link("a"), income_paise: d.incomeA }, { slot: "b", name: d.b, linked_user_id: d.bUser, income_paise: d.incomeB }],
      }));
      setEditing(false);
    } catch (e) { setFormError(e); } finally { setSaving(false); }
  };
  const start = async () => {
    if (!month) return;
    setSaving(true);
    try {
      const created = await server.createPlan(month);
      // The plan exists from here on, so a failed auto-fill still opens it; the button inside tries again.
      setDetail(await server.autofillPlan(month).catch((e) => { toast.error(msg(e)); return created; }));
    } catch (e) { toast.error(msg(e)); } finally { setSaving(false); }
  };

  const title = "Budget planner";
  const description = "Plan each month together: income, what you expect to spend, and how much extra cash is left.";

  if (household === undefined || !month) {
    return <PageLayout title={title} icon={UsersThree} description={description} error={error}><div className="grid gap-4"><StatSkeleton /><PanelSkeleton /></div></PageLayout>;
  }
  if (household === null) {
    return (
      <PageLayout title={title} icon={UsersThree} description={description} error={error}>
        <Card title="Set up your household" padding="md" className="max-w-[640px]">
          <p className="mb-4 text-[13px] text-sub">Add both names and what each of you usually earns. You can change any of it later.</p>
          <BudgetHouseholdForm household={null} defaultA="" pending={saving} error={formError} submitLabel="Start planning" onSubmit={saveHousehold} />
        </Card>
      </PageLayout>
    );
  }

  const [a, b] = names(household);
  return (
    <PageLayout title={title} icon={UsersThree} description={household.shared_with_me ? `Shared with you. ${description}` : description} error={error}
      action={<Button variant="ghost" icon={PencilSimple} onClick={() => setEditing(true)}>{a} & {b}</Button>}>
      {editing && (
        <Modal title="Household" subtitle="Names and usual incomes" icon={UsersThree} onClose={() => setEditing(false)}>
          <BudgetHouseholdForm household={household} pending={saving} error={formError} submitLabel="Save" onSubmit={saveHousehold} />
          <p className="mt-3 text-[12px] text-muted">Changing a usual income only affects plans you start from now on. Existing months keep theirs.</p>
        </Modal>
      )}
      <MonthSwitcher month={month} onChange={setMonth} />
      {detail === undefined ? <div className="grid gap-4"><StatSkeleton /><PanelSkeleton /></div>
        : detail === null ? (
          <div className="border border-line bg-surface">
            <EmptyState icon={UsersThree} action={<Button onClick={start} loading={saving}>Start {monthLabel(month)}</Button>}>
              No plan for {monthLabel(month)} yet. It starts with your usual incomes, and lines filled in from your loans, mandates, card statements, SIPs and recent spending.
            </EmptyState>
          </div>
        ) : <PlanEditor key={`${month}-${detail.plan.id}`} month={month} initial={detail} household={household} onGone={() => setDetail(null)} />}
    </PageLayout>
  );
}

function MonthSwitcher({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  const now = currentMonth();
  return (
    <div className="mb-5 flex flex-wrap items-center gap-2">
      <Button variant="ghost" size="icon" icon={CaretLeft} aria-label="Previous month" onClick={() => onChange(shiftMonth(month, -1))} />
      <h2 className="min-w-[10.5rem] text-center text-[17px] font-semibold tracking-tight">{monthLabel(month)}</h2>
      <Button variant="ghost" size="icon" icon={CaretRight} aria-label="Next month" onClick={() => onChange(shiftMonth(month, 1))} />
      {month !== now && <Button variant="quiet" size="sm" onClick={() => onChange(now)}>This month</Button>}
    </div>
  );
}

type Job = () => Promise<unknown>;

/**
 * One month's plan. It keeps its own copy of the plan and lines: you edit that copy, the totals follow at once, and each change is saved
 * a moment after you stop typing (one line at a time, in order). Nothing is refetched mid-edit, so a slow save can never undo what you typed.
 */
function PlanEditor({ month, initial, household, onGone }: { month: string; initial: PlanDetail; household: Household; onGone: () => void }) {
  const dialogs = useDialogs();
  const [cats, setCats] = useState<Category[]>([]);
  useEffect(() => { server.listCategories().then(setCats, (e) => toast.error(msg(e))); }, []);
  const [plan, setPlan] = useState<Plan>(initial.plan);
  const [lines, setLines] = useState<Line[]>(initial.lines);
  const [adding, setAdding] = useState(false);
  const [filling, setFilling] = useState(false);
  const [unsaved, setUnsaved] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState<string | null>(null);
  const [nm0, nm1] = names(household);

  const { rows, summary } = useMemo(() => fill(plan, lines), [plan, lines]);
  const latest = useRef({ plan, lines });
  latest.current = { plan, lines };
  const timers = useRef(new Map<string, { t: ReturnType<typeof setTimeout>; job: Job }>());
  const tails = useRef(new Map<string, Promise<unknown>>());

  const mark = (key: string, on: boolean) => setUnsaved((s) => { const n = new Set(s); if (on) n.add(key); else n.delete(key); return n; });
  // Jobs for one key run one after another, so two quick saves of a line cannot arrive out of order.
  const run = useCallback((key: string, job: Job) => {
    const prev = tails.current.get(key) ?? Promise.resolve();
    const p = prev.catch(() => undefined).then(job).then(() => { setFailed(null); }, (e) => { setFailed(msg(e)); }).finally(() => { if (!timers.current.has(key)) mark(key, false); }); // a newer edit still waiting keeps it marked
    tails.current.set(key, p);
  }, []);
  const schedule = useCallback((key: string, job: Job) => {
    const old = timers.current.get(key);
    if (old) clearTimeout(old.t);
    mark(key, true);
    timers.current.set(key, { job, t: setTimeout(() => { timers.current.delete(key); run(key, job); }, SAVE_DELAY) });
  }, [run]);
  const flush = useCallback(() => { for (const [key, { t, job }] of timers.current) { clearTimeout(t); run(key, job); } timers.current.clear(); }, [run]);
  useEffect(() => {
    const hide = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", flush);
    return () => { document.removeEventListener("visibilitychange", hide); window.removeEventListener("pagehide", flush); flush(); };
  }, [flush]);

  const editPlan = (patch: Partial<Plan>) => {
    setPlan((p) => ({ ...p, ...patch }));
    schedule("plan", async () => {
      const p = latest.current.plan;
      await server.patchPlan(month, { income_a_paise: p.income_a_paise, income_b_paise: p.income_b_paise, buffer_paise: p.buffer_paise, note: p.note });
    });
  };
  const editLine = (id: string, patch: Partial<Line>) => {
    setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));
    schedule(`line:${id}`, async () => {
      const l = latest.current.lines.find((x) => x.id === id);
      if (l && !lineProblem(l)) await server.putLine(l); // a half-typed line waits; its message shows under it
    });
  };
  const addLine = async (bucket: Bucket, name: string) => {
    setAdding(true);
    try {
      const body = lineBody({ id: "", position: 0, name, bucket, category_id: null, owner: "shared", split_mode: "equal", split_a_bp: 5000, amount_type: "fixed", amount_paise: 0, low_paise: null, high_paise: null, start_paise: null, settles_month: null, ends_month: null, on_card: false, note: "" }, false);
      const saved = await server.addLine(month, body);
      setLines((ls) => [...ls, saved]);
      return true;
    } catch (e) { toast.error(msg(e)); return false; } finally { setAdding(false); }
  };
  const removeLine = async (l: Line) => {
    if (!(await dialogs.confirm({ title: `Delete ${l.name || "this line"}?`, message: "It is removed from this month's plan.", confirmLabel: "Delete", tone: "danger" }))) return;
    const pending = timers.current.get(`line:${l.id}`);
    if (pending) { clearTimeout(pending.t); timers.current.delete(`line:${l.id}`); mark(`line:${l.id}`, false); }
    setLines((ls) => ls.filter((x) => x.id !== l.id));
    run(`line:${l.id}`, () => server.deleteLine(l.id));
  };
  const autofill = async () => {
    setFilling(true);
    try {
      flush();
      await Promise.allSettled([...tails.current.values()]); // save typed changes first, so the reply includes them
      const d = await server.autofillPlan(month);
      // Keep the local copy of lines you already have: you may have typed in one while this ran.
      setLines((ls) => [...ls, ...d.lines.filter((n) => !ls.some((l) => l.id === n.id))]);
      toast.success(d.added ? `Added ${d.added} line${d.added > 1 ? "s" : ""}` : "Nothing new to add");
    } catch (e) { toast.error(msg(e)); } finally { setFilling(false); }
  };
  const removePlan = async () => {
    if (!(await dialogs.confirm({ title: `Delete the ${monthLabel(month)} plan?`, message: "All its lines are removed too. This cannot be undone.", confirmLabel: "Delete plan", tone: "danger" }))) return;
    for (const { t } of timers.current.values()) clearTimeout(t);
    timers.current.clear();
    try { await Promise.allSettled([...tails.current.values()]); await server.deletePlan(month); onGone(); } catch (e) { toast.error(msg(e)); }
  };

  const invalid = rows.filter((r) => lineProblem(r.line)).length;
  const status = failed ? { tone: "bad" as const, text: `Not saved: ${failed}` }
    : invalid > 0 ? { tone: "warn" as const, text: `${invalid} line${invalid > 1 ? "s" : ""} need fixing before they save` }
    : unsaved.size > 0 ? { tone: "neutral" as const, text: "Saving…" }
    : { tone: "good" as const, text: "All changes saved" };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Badge variant={status.tone} role="status" aria-live="polite">{status.text}</Badge>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" icon={MagicWand} onClick={autofill} loading={filling}>Auto-fill</Button>
          <Button variant="quiet" size="sm" icon={Trash} onClick={removePlan} className="hover:text-loss">Delete plan</Button>
        </div>
      </div>

      <BudgetSummary s={summary} a={nm0} b={nm1} />

      <Card title="Income and small-spend buffer" padding="md">
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label={`${nm0}'s income`}><RupeeInput size="md" paise={plan.income_a_paise} aria-label={`${nm0}'s income`} onPaise={(v) => editPlan({ income_a_paise: v })} /></FormField>
          <FormField label={`${nm1}'s income`}><RupeeInput size="md" paise={plan.income_b_paise} aria-label={`${nm1}'s income`} onPaise={(v) => editPlan({ income_b_paise: v })} /></FormField>
          <FormField label="Small-spend buffer" hint="Bank SMS alerts can miss spends under ₹100. Set a little aside for them">
            <RupeeInput size="md" paise={plan.buffer_paise} aria-label="Small-spend buffer" onPaise={(v) => editPlan({ buffer_paise: v })} />
          </FormField>
        </div>
      </Card>

      <BudgetLines rows={rows} names={[nm0, nm1]} cats={cats} adding={adding} onEdit={editLine} onDelete={removeLine} onAdd={addLine} />
    </div>
  );
}
