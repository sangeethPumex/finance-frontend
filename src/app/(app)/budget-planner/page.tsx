"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CaretLeft, CaretRight, CheckCircle, ClockCounterClockwise, Copy, DownloadSimple, Lock, MagicWand, PencilSimple, Trash, UsersThree } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Badge, Button, Input, RupeeInput } from "@/components/atoms";
import { Card, EmptyState, FormField, InlineError, Menu, Modal, PageHeader, PanelSkeleton, StatSkeleton, Tabs, type MenuItem } from "@/components/molecules";
import { BudgetActuals, BudgetFlow, BudgetHouseholdForm, BudgetLineDrawer, BudgetOverview, BudgetTable, useDialogs, type HouseholdDraft } from "@/components/organisms";
import type { Category } from "@/lib/api";
import { MAX_LINES, accountLabel, compare, currentMonth, fill, lineBody, lineProblem, monthLabel, planCSV, shiftMonth, type Account, type Actuals, type Bucket, type Household, type Line, type Plan, type PlanDetail, type Revision, type Status, type Vendor, type Who } from "@/lib/budget-plan";
import * as server from "@/lib/budget-plan-api";
import { inr } from "@/lib/money";

const SAVE_DELAY = 600; // ms after the last keystroke
const msg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const names = (h: Household): [string, string] => [h.members.find((m) => m.slot === "a")?.name ?? "A", h.members.find((m) => m.slot === "b")?.name ?? "B"];

type View = "overview" | "plan" | "flow" | "actual";
const STATUS = { draft: { label: "Draft", tone: "warn" }, finalised: { label: "Finalised", tone: "good" }, closed: { label: "Closed", tone: "outline" } } as const;
const EVENT = { finalised: "Finalised", reopened: "Reopened for editing", closed: "Month closed" } as const;

/** What the page header carries for the state the month is in. */
type HeaderParts = { status?: React.ReactNode; actions?: React.ReactNode; menu: MenuItem[] };

export default function BudgetPlanner() {
  const [month, setMonth] = useState<string | null>(null);
  const [household, setHousehold] = useState<Household | null | undefined>(undefined); // undefined: loading, null: not set up
  const [detail, setDetail] = useState<PlanDetail | null | undefined>(undefined); // undefined: loading, null: no plan this month
  const [error, setError] = useState<unknown>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<unknown>(null);
  const [view, setView] = useState<View>("overview");
  const [who, setWho] = useState<Who>("household");
  const [reload, setReload] = useState(0);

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
  }, [month, ready, reload]);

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

  const copyPrevious = async () => {
    if (!month) return;
    setSaving(true);
    try { setDetail(await server.copyPlan(month, shiftMonth(month, -1))); }
    catch (e) { toast.error(msg(e) === "not found" ? `There is no ${monthLabel(shiftMonth(month, -1))} plan to copy` : msg(e)); }
    finally { setSaving(false); }
  };

  const title = "Budget planner";
  const loading = <div className="grid gap-4"><StatSkeleton /><PanelSkeleton /></div>;

  if (household === undefined || !month) {
    return <><PageHeader compact title={title} /><InlineError error={error} />{loading}</>;
  }
  if (household === null) {
    return (
      <>
        <PageHeader compact title={title} description="Plan each month together: income, what you expect to spend, and how much cash is left." />
        <InlineError error={error} />
        <Card title="Set up your household" padding="md" className="max-w-[640px]">
          <p className="mb-4 text-[13px] text-sub">Add both names and what each of you usually earns. You can change any of it later.</p>
          <BudgetHouseholdForm household={null} defaultA="" pending={saving} error={formError} submitLabel="Start planning" onSubmit={saveHousehold} />
        </Card>
      </>
    );
  }

  const [a, b] = names(household);
  const members: MenuItem = { label: "Manage household members", icon: UsersThree, onSelect: () => setEditing(true) };
  const header = ({ status, actions, menu }: HeaderParts) => (
    <PageHeader compact title={title} description={`${a} & ${b} · ${household.shared_with_me ? "Shared with you" : "Household"}`}
      action={(
        <div className="flex flex-wrap items-center gap-2">
          {status}
          <MonthSwitcher month={month} onChange={setMonth} />
          {actions}
          <Menu items={menu} />
        </div>
      )} />
  );

  return (
    <>
      {editing && (
        <Modal title="Household" subtitle="Names and usual incomes" icon={UsersThree} onClose={() => setEditing(false)}>
          <BudgetHouseholdForm household={household} pending={saving} error={formError} submitLabel="Save" onSubmit={saveHousehold} />
          <p className="mt-3 text-[12px] text-muted">Changing a usual income only affects plans you start from now on. Existing months keep theirs.</p>
        </Modal>
      )}
      {detail === undefined || detail === null || detail.plan.month !== month ? (
        <>
          {header({ menu: [members] })}
          <div className="mb-4 empty:hidden"><InlineError error={error} /></div>
          {detail === null ? (
            <div className="border border-line bg-surface">
              <EmptyState icon={UsersThree} action={(
                <div className="flex flex-wrap justify-center gap-2">
                  <Button onClick={start} loading={saving}>Start {monthLabel(month)}</Button>
                  <Button variant="ghost" icon={Copy} onClick={copyPrevious} disabled={saving}>Copy {monthLabel(shiftMonth(month, -1))}</Button>
                </div>
              )}>
                No plan for {monthLabel(month)} yet. Start fills lines in from your loans, mandates, card statements, SIPs and recent spending. Copy carries last month&apos;s lines over.
              </EmptyState>
            </div>
          ) : loading}
        </>
      ) : (
        <PlanEditor key={`${detail.plan.id}-${reload}`} month={month} initial={detail} household={household} header={header} members={members}
          onHousehold={setHousehold} view={view} onView={setView} who={who} onWho={setWho} onMonth={setMonth} onReload={() => setReload((n) => n + 1)} onGone={() => setDetail(null)} />
      )}
    </>
  );
}

function MonthSwitcher({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  const now = currentMonth();
  return (
    <div className="flex items-center gap-1">
      {month !== now && <Button variant="quiet" size="sm" onClick={() => onChange(now)}>This month</Button>}
      <Button variant="ghost" size="icon" icon={CaretLeft} aria-label="Previous month" onClick={() => onChange(shiftMonth(month, -1))} />
      <h2 className="min-w-[9.5rem] text-center text-[15px] font-semibold tracking-tight">{monthLabel(month)}</h2>
      <Button variant="ghost" size="icon" icon={CaretRight} aria-label="Next month" onClick={() => onChange(shiftMonth(month, 1))} />
    </div>
  );
}

type Job = () => Promise<unknown>;

/**
 * One month's plan, shown three ways over the same lines. It keeps its own copy of the plan and lines: you edit that copy, the totals
 * follow at once, and each change is saved a moment after you stop typing (one line at a time, in order). Nothing is refetched
 * mid-edit, so a slow save can never undo what you typed. Only a draft can be changed.
 */
function PlanEditor({ month, initial, household, header, members, onHousehold, view, onView, who, onWho, onMonth, onReload, onGone }: {
  month: string; initial: PlanDetail; household: Household; header: (p: HeaderParts) => React.ReactNode; members: MenuItem;
  onHousehold: (h: Household) => void; view: View; onView: (v: View) => void; who: Who; onWho: (w: Who) => void; onMonth: (m: string) => void; onReload: () => void; onGone: () => void;
}) {
  const dialogs = useDialogs();
  const [cats, setCats] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  useEffect(() => {
    server.listCategories().then(setCats, (e) => toast.error(msg(e)));
    server.listAccounts().then(setAccounts, (e) => toast.error(msg(e)));
    server.listVendors().then(setVendors, (e) => toast.error(msg(e)));
  }, []);
  const [plan, setPlan] = useState<Plan>(initial.plan);
  const [lines, setLines] = useState<Line[]>(initial.lines);
  const [busy, setBusy] = useState(false);
  const [unsaved, setUnsaved] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState<string | null>(null);
  const failedRef = useRef<string | null>(null);
  const fail = useCallback((m: string | null) => { failedRef.current = m; setFailed(m); }, []);
  const [drawer, setDrawer] = useState<{ id: string; edit: boolean } | null>(null);
  const [copying, setCopying] = useState(false);
  const [history, setHistory] = useState(false);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [actuals, setActuals] = useState<Actuals | null>(null);
  const [nm0, nm1] = names(household);
  const readOnly = plan.status !== "draft";
  const ended = month < currentMonth();

  const loadRevisions = useCallback(() => { server.listRevisions(month).then(setRevisions, (e) => toast.error(msg(e))); }, [month]);
  useEffect(loadRevisions, [loadRevisions]);
  useEffect(() => {
    if (view !== "actual") return;
    let live = true;
    server.getActuals(month).then((x) => live && setActuals(x), (e) => toast.error(msg(e)));
    return () => { live = false; };
  }, [view, month]);

  const { rows } = useMemo(() => fill(plan, lines), [plan, lines]);
  const latest = useRef({ plan, lines });
  latest.current = { plan, lines };
  const timers = useRef(new Map<string, { t: ReturnType<typeof setTimeout>; job: Job }>());
  const tails = useRef(new Map<string, Promise<unknown>>());

  const mark = (key: string, on: boolean) => setUnsaved((s) => { const n = new Set(s); if (on) n.add(key); else n.delete(key); return n; });
  // Jobs for one key run one after another, so two quick saves of a line cannot arrive out of order.
  const run = useCallback((key: string, job: Job) => {
    const prev = tails.current.get(key) ?? Promise.resolve();
    const p = prev.catch(() => undefined).then(job).then(() => { fail(null); }, (e) => { fail(msg(e)); }).finally(() => { if (!timers.current.has(key)) mark(key, false); }); // a newer edit still waiting keeps it marked
    tails.current.set(key, p);
  }, [fail]);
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

  const settle = async () => { flush(); await Promise.allSettled([...tails.current.values()]); };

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
      if (l && !lineProblem(l)) await server.putLine(l); // a half-typed line waits; its message shows beside it
    });
  };
  const addLine = async (bucket: Bucket = "flexible", accountId: string | null = null) => {
    const name = await dialogs.prompt({ title: "Add allocation", label: "Name", placeholder: "e.g. Groceries", maxLength: 80, confirmLabel: "Add", validate: (v) => (v ? undefined : "Give it a name") });
    if (name === null) return;
    try {
      const body = lineBody({ id: "", position: 0, name, bucket, category_id: null, owner: who === "household" ? "shared" : who, split_mode: "equal", split_a_bp: 5000, amount_type: "fixed", amount_paise: 0, low_paise: null, high_paise: null, start_paise: null, settles_month: null, ends_month: null, on_card: false, note: "", account_id: accountId, vendor_id: null }, false);
      const saved = await server.addLine(month, body);
      setLines((ls) => [...ls, saved]);
      setDrawer({ id: saved.id, edit: true });
    } catch (e) { toast.error(msg(e)); }
  };
  const removeLines = async (gone: Line[]) => {
    const one = gone.length === 1;
    if (!(await dialogs.confirm({ title: one ? `Delete ${gone[0].name || "this line"}?` : `Delete ${gone.length} lines?`, message: `${one ? "It is" : "They are"} removed from this month's plan.`, confirmLabel: "Delete", tone: "danger" }))) return;
    setDrawer(null);
    const ids = new Set(gone.map((l) => l.id));
    setLines((ls) => ls.filter((x) => !ids.has(x.id)));
    for (const { id } of gone) {
      const pending = timers.current.get(`line:${id}`);
      if (pending) { clearTimeout(pending.t); timers.current.delete(`line:${id}`); mark(`line:${id}`, false); }
      run(`line:${id}`, () => server.deleteLine(id));
    }
  };

  /** Adds lines from the records or from last month; what is already here is never changed. */
  const addFrom = async (get: () => Promise<PlanDetail & { added: number }>, missing?: string) => {
    setBusy(true);
    try {
      await settle(); // save typed changes first, so the reply includes them
      const d = await get();
      // Keep the local copy of lines you already have: you may have typed in one while this ran.
      setLines((ls) => [...ls, ...d.lines.filter((n) => !ls.some((l) => l.id === n.id))]);
      toast.success(d.added ? `Added ${d.added} line${d.added > 1 ? "s" : ""}` : "Nothing new to add");
    } catch (e) { toast.error(missing && msg(e) === "not found" ? missing : msg(e)); } finally { setBusy(false); }
  };

  const invalid = rows.filter((r) => lineProblem(r.line)).length;
  const move = async (to: Status) => {
    if (to === "draft" && !(await dialogs.confirm({ title: `Edit the ${monthLabel(month)} plan?`, message: "It goes back to a draft. What was first finalised is kept as the baseline.", confirmLabel: "Edit plan" }))) return;
    if (to === "closed" && !(await dialogs.confirm({ title: `Close ${monthLabel(month)}?`, message: "The plan is kept as history, to compare with what was spent. You can still reopen it.", confirmLabel: "Close month" }))) return;
    setBusy(true);
    try {
      await settle();
      if (to !== "draft" && (invalid > 0 || failedRef.current)) { toast.error(invalid > 0 ? "Fix the lines marked in the plan first" : "Some changes are not saved yet"); return; }
      const d = await server.setStatus(month, to);
      setPlan(d.plan);
      setLines(d.lines);
      fail(null);
      loadRevisions();
    } catch (e) { toast.error(msg(e)); } finally { setBusy(false); }
  };

  const copyTo = async (target: string) => {
    setBusy(true);
    try {
      await settle();
      const d = await server.copyPlan(target, month);
      toast.success(`${d.added ? `Copied ${d.added} line${d.added > 1 ? "s" : ""}` : "Nothing new to copy"} to ${monthLabel(target)}`);
      setCopying(false);
      onMonth(target);
    } catch (e) { toast.error(msg(e)); } finally { setBusy(false); }
  };
  const catNames = useMemo(() => new Map(cats.map((c) => [c.id, c.name])), [cats]);
  const vendorNames = useMemo(() => new Map(vendors.map((v) => [v.id, v.name])), [vendors]);
  const accountNames = useMemo(() => new Map(accounts.map((a) => [a.id, accountLabel(a)])), [accounts]);
  const setSalaryAccount = (slot: "a" | "b", id: string | null) => { server.setSalaryAccount(slot, id).then(onHousehold, (e) => toast.error(msg(e))); };
  const exportCSV = () => {
    const url = URL.createObjectURL(new Blob(["\ufeff", planCSV(rows, [nm0, nm1], catNames, vendorNames, accountNames)], { type: "text/csv;charset=utf-8" })); // the mark makes Excel read ₹ and names correctly
    Object.assign(document.createElement("a"), { href: url, download: `budget-${month}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const removePlan = async () => {
    if (!(await dialogs.confirm({ title: `Delete the ${monthLabel(month)} plan?`, message: "All its lines and history are removed too. This cannot be undone.", confirmLabel: "Delete plan", tone: "danger" }))) return;
    for (const { t } of timers.current.values()) clearTimeout(t);
    timers.current.clear();
    try { await Promise.allSettled([...tails.current.values()]); await server.deletePlan(month); onGone(); } catch (e) { toast.error(msg(e)); }
  };

  // The plan as first finalised, worked out for this month, is what later changes are measured against.
  const baseline = useMemo(() => {
    const first = revisions.find((r) => r.event === "finalised");
    return first ? fill({ ...plan, income_a_paise: first.snapshot.income_a_paise, income_b_paise: first.snapshot.income_b_paise, buffer_paise: first.snapshot.buffer_paise }, first.snapshot.lines).rows : null;
  }, [revisions, plan]);
  const baselineByLine = useMemo(() => baseline && new Map(baseline.map((r) => [r.line.id, r.range.expected_paise])), [baseline]);

  const open = drawer && rows.find((r) => r.line.id === drawer.id);
  const empty: Actuals = { month, categories: [], card_bills_paise: 0 };
  const state = STATUS[plan.status];

  return (
    <div>
      {header({
        status: (
          <>
            <span role="status" aria-live="polite" className="text-[12px] text-muted">
              {failed ? "" : invalid > 0 ? "" : unsaved.size > 0 ? "Saving…" : readOnly ? "" : "Saved"}
            </span>
            <Badge variant={state.tone}>{plan.status === "draft" ? null : <Lock size={11} weight="bold" />}{state.label}</Badge>
          </>
        ),
        actions: (
          <>
            {plan.status === "draft" && !ended && <Button size="sm" icon={CheckCircle} onClick={() => move("finalised")} loading={busy}>Finalise plan</Button>}
            {readOnly && <Button size="sm" variant="ghost" icon={PencilSimple} onClick={() => move("draft")} disabled={busy}>Edit plan</Button>}
            {plan.status !== "closed" && ended && <Button size="sm" icon={Lock} onClick={() => move("closed")} loading={busy}>Close month</Button>}
          </>
        ),
        menu: [
          ...(plan.status === "draft" && ended ? [{ label: "Finalise plan", icon: CheckCircle, onSelect: () => void move("finalised") }] : []),
          { label: "Auto-fill from your records", icon: MagicWand, disabled: readOnly || busy, onSelect: () => void addFrom(() => server.autofillPlan(month)) },
          { label: "Auto-fill from previous month", icon: Copy, disabled: readOnly || busy, onSelect: () => void addFrom(() => server.copyPlan(month, shiftMonth(month, -1)), `There is no ${monthLabel(shiftMonth(month, -1))} plan to copy`) },
          { label: "Copy plan to another month", icon: Copy, onSelect: () => setCopying(true) },
          members,
          { label: "Export plan (CSV)", icon: DownloadSimple, onSelect: exportCSV },
          { label: "View revision history", icon: ClockCounterClockwise, onSelect: () => setHistory(true) },
          { label: "Delete plan", icon: Trash, danger: true, onSelect: () => void removePlan() },
        ],
      })}

      {(failed || invalid > 0) && (
        <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-2 border border-loss bg-loss-bg px-4 py-2 text-[13px] text-loss">
          <span>{failed ? `Not saved: ${failed}` : `${invalid} line${invalid > 1 ? "s" : ""} need fixing before they save`}</span>
          {failed && <Button variant="ghost" size="sm" onClick={onReload}>Reload the plan</Button>}
        </div>
      )}
      {ended && plan.status !== "closed" && <p className="mb-4 text-[12px] text-muted">{monthLabel(month)} has ended. Close the month to keep it as history.</p>}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Tabs value={view} onChange={onView} items={[{ value: "overview", label: "Overview" }, { value: "plan", label: "Plan" }, { value: "flow", label: "Money flow" }, { value: "actual", label: "Plan vs Actual" }]} />
        <Tabs value={who} onChange={onWho} items={[{ value: "household", label: "Household" }, { value: "a", label: nm0 }, { value: "b", label: nm1 }]} />
      </div>

      {view === "overview" && <BudgetOverview plan={plan} rows={rows} names={[nm0, nm1]} who={who} onPerson={onWho} onGroup={() => onView("plan")} />}

      {view === "plan" && (
        <div className="space-y-4">
          <Card title="Income and small-spend buffer" padding="md">
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField label={`${nm0}'s income`}><RupeeInput size="md" disabled={readOnly} paise={plan.income_a_paise} aria-label={`${nm0}'s income`} onPaise={(v) => editPlan({ income_a_paise: v })} /></FormField>
              <FormField label={`${nm1}'s income`}><RupeeInput size="md" disabled={readOnly} paise={plan.income_b_paise} aria-label={`${nm1}'s income`} onPaise={(v) => editPlan({ income_b_paise: v })} /></FormField>
              <FormField label="Small-spend buffer" hint="Bank SMS alerts can miss spends under ₹100. Set a little aside for them">
                <RupeeInput size="md" disabled={readOnly} paise={plan.buffer_paise} aria-label="Small-spend buffer" onPaise={(v) => editPlan({ buffer_paise: v })} />
              </FormField>
            </div>
          </Card>
          <BudgetTable rows={rows} names={[nm0, nm1]} cats={cats} vendors={vendors} accounts={accounts} who={who} readOnly={readOnly} baseline={baselineByLine} full={rows.length >= MAX_LINES}
            onEdit={editLine} onOpen={(id) => setDrawer({ id, edit: false })} onAdd={addLine} onDelete={removeLines} />
          {rows.length >= MAX_LINES && <p className="text-[12px] text-muted">A plan holds up to {MAX_LINES} lines.</p>}
        </div>
      )}

      {view === "flow" && (
        <BudgetFlow plan={plan} rows={rows} who={who} members={household.members} accounts={accounts} cats={cats} vendors={vendors} readOnly={readOnly}
          full={rows.length >= MAX_LINES} onSalaryAccount={setSalaryAccount} onEdit={editLine} onOpen={(id) => setDrawer({ id, edit: false })} onAdd={addLine} />
      )}

      {view === "actual" && (actuals === null ? <PanelSkeleton /> : (
        <BudgetActuals rows={compare(rows, actuals, catNames)} personView={who !== "household"}
          original={baseline && new Map(compare(baseline, empty, catNames).map((r) => [r.key, r.planned]))}
          ownerName={household.shared_with_me ? "the plan owner" : ownerName(household)} />
      ))}

      {open && drawer && (
        <BudgetLineDrawer key={open.line.id} row={open} names={[nm0, nm1]} cats={cats} vendors={vendors} accounts={accounts} readOnly={readOnly} startEditing={drawer.edit} original={baselineByLine?.get(open.line.id)}
          onEdit={(p) => editLine(open.line.id, p)} onDelete={() => removeLines([open.line])} onClose={() => setDrawer(null)} />
      )}

      {copying && <CopyModal month={month} pending={busy} onCopy={copyTo} onClose={() => setCopying(false)} />}

      {history && (
        <Modal title="Revision history" subtitle={monthLabel(month)} icon={ClockCounterClockwise} onClose={() => setHistory(false)}>
          {revisions.length === 0 ? <p className="text-[13px] text-muted">Nothing yet. Each time the plan is finalised, reopened or closed, it is kept here.</p> : (
            <ol>
              {[...revisions].reverse().map((r) => {
                const s = r.snapshot.summary;
                return (
                  <li key={r.id} className="border-b border-line-soft py-3 text-[13px] last:border-0">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-semibold">{EVENT[r.event]}{r === revisions.find((x) => x.event === "finalised") && <Badge variant="outline" className="ml-2">Baseline</Badge>}</span>
                      <time className="text-[12px] text-muted" dateTime={r.created_at}>{new Date(r.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</time>
                    </div>
                    <p className="num mt-1 text-[12px] text-muted">
                      {r.snapshot.lines.length} lines · income {inr(s.income_paise)} · allocated {inr(s.committed_paise + s.spending_paise + s.investment_paise)} · unallocated {inr(s.expected_extra_paise)}
                    </p>
                  </li>
                );
              })}
            </ol>
          )}
        </Modal>
      )}
    </div>
  );
}

/** Whose transactions the actuals are: the partner the planner is not shared to. */
function ownerName(h: Household): string {
  return h.members.find((m) => m.linked_user_id == null)?.name ?? "your";
}

function CopyModal({ month, pending, onCopy, onClose }: { month: string; pending: boolean; onCopy: (target: string) => void; onClose: () => void }) {
  const [target, setTarget] = useState(shiftMonth(month, 1));
  const same = !target || target === month;
  return (
    <Modal title="Copy plan" subtitle={`From ${monthLabel(month)}`} icon={Copy} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!same) onCopy(target); }}>
        <FormField label="To month" error={same ? "Pick another month" : undefined}>
          <Input type="month" value={target} autoFocus onChange={(e) => setTarget(e.target.value)} />
        </FormField>
        <p className="text-[12px] text-muted">Lines that month does not have yet are added. Card dues and lines that have ended are left out, and nothing already there changes.</p>
        <div className="flex justify-end"><Button type="submit" loading={pending} disabled={same}>Copy</Button></div>
      </form>
    </Modal>
  );
}
