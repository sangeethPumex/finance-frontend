"use client";

import { CheckSquare, Plus } from "@phosphor-icons/react";
import { useState } from "react";
import { Badge, Button } from "@/components/atoms";
import { Card, EmptyState, Meter, Tabs } from "@/components/molecules";
import { CreateForm, Loaded, RecordDialog, SearchBox, useDialogs } from "@/components/organisms";
import { PageLayout } from "@/components/templates";
import { cn } from "@/lib/cn";
import { choices, day, EVENTS, labelOf, matches, nameOf, PRIORITIES, send, TIMEFRAMES, useSave, useTasks, useTeam, type Task } from "@/lib/planner";
import { toDay, type Field } from "@/lib/planner-form";

const BLANK = { events: ["wedding"], timeframe: "3–6 months", priority: "medium" };

function TaskDialog({ task, onClose }: { task: Task | null; onClose: () => void }) {
  const team = useTeam(), save = useSave();
  const fields: Field[] = [
    { name: "title", label: "Task", required: true, wide: true },
    { name: "timeframe", label: "When", type: "select", options: TIMEFRAMES },
    { name: "priority", label: "Priority", type: "select", options: PRIORITIES },
    { name: "dueDate", label: "Due date", type: "date" },
    { name: "assigneeId", label: "Assigned to", type: "select", nullable: true, placeholder: "Unassigned", options: choices(team.rows) },
    { name: "events", label: "Event", type: "multi", options: EVENTS },
    { name: "notes", label: "Notes", type: "textarea" },
  ];
  return (
    <RecordDialog title={task ? "Edit task" : "Add task"} icon={CheckSquare} fields={fields} initial={task ?? BLANK} onClose={onClose}
      onSave={(v) => save(() => (task ? send(`/tasks/${task.id}`, "PATCH", v) : send("/tasks", "POST", v)), task ? "Task updated" : "Task added")}
      onDelete={task ? () => save(() => send(`/tasks/${task.id}`, "DELETE"), "Task deleted") : undefined} />
  );
}

export default function Checklist() {
  const q = useTasks(), team = useTeam(), save = useSave(), dialogs = useDialogs();
  const [groupBy, setGroupBy] = useState<"timeframe" | "person">("timeframe");
  const [hideDone, setHideDone] = useState(false), [search, setSearch] = useState("");
  const [editing, setEditing] = useState<{ task: Task | null }>();
  const done = q.rows.filter((t) => t.done).length, today = toDay(new Date().toISOString());
  const shown = q.rows.filter((t) => !(hideDone && t.done) && matches(search, t.title, t.notes));
  const groups = (groupBy === "timeframe"
    ? TIMEFRAMES.map((tf) => ({ title: tf.label, tasks: shown.filter((t) => t.timeframe === tf.value) }))
    : [...team.rows.map((p) => ({ title: p.name, tasks: shown.filter((t) => t.assigneeId === p.id) })), { title: "Unassigned", tasks: shown.filter((t) => !nameOf(team.rows, t.assigneeId)) }]
  ).filter((g) => g.tasks.length);
  return (
    <PageLayout title="Checklist" icon={CheckSquare} error={q.error} description="Everything to do, in time order" action={<Button icon={Plus} onClick={() => setEditing({ task: null })}>Add task</Button>}>
      <Loaded q={q}>
        <div className="space-y-4">
          <CreateForm
            fields={[{ name: "title", placeholder: "Add a task…", required: true, className: "min-w-[240px]" }, { name: "timeframe", type: "select", placeholder: "When", required: true, options: TIMEFRAMES }]}
            onSubmit={(v, reset) => { void save(() => send("/tasks", "POST", { ...BLANK, notes: "", title: v.title.trim(), timeframe: v.timeframe })).then((ok) => ok && reset()); }} />
          {q.rows.length === 0 ? (
            <EmptyState icon={CheckSquare} action={<Button onClick={() => save(() => send("/tasks/seed-defaults", "POST"), "Default checklist added")}>Add default checklist</Button>}>Your checklist is empty.</EmptyState>
          ) : (
            <>
              <Card padding="sm"><div className="mb-2 flex justify-between text-xs text-muted"><span>Progress</span><span className="num">{done} of {q.rows.length} done</span></div><Meter ratio={done / q.rows.length} tone="neutral" /></Card>
              <div className="flex flex-wrap items-center gap-3">
                <SearchBox value={search} onChange={setSearch} placeholder="Search tasks" />
                <Tabs value={groupBy} onChange={setGroupBy} items={[{ value: "timeframe", label: "By timeframe" }, { value: "person", label: "By person" }]} />
                <label className="flex min-h-9 items-center gap-2 text-[13px]"><input type="checkbox" className="size-4 accent-ink" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />Hide done</label>
              </div>
              {groups.length === 0 && <EmptyState icon={CheckSquare}>{search ? "No tasks match." : "Everything is done."}</EmptyState>}
              {groups.map((g) => (
                <Card key={g.title} title={g.title} action={<span className="num text-xs text-muted">{g.tasks.filter((t) => t.done).length}/{g.tasks.length}</span>}>
                  <ul className="divide-y divide-line-soft">
                    {g.tasks.map((t) => (
                      <li key={t.id} className="flex items-center gap-3 py-2">
                        <input type="checkbox" className="size-4 shrink-0 accent-ink" checked={t.done} aria-label={`Mark "${t.title}" as ${t.done ? "not done" : "done"}`}
                          onChange={async () => { if (t.done && !(await dialogs.confirm({ title: "Mark as not done?", message: t.title }))) return; await save(() => send(`/tasks/${t.id}/toggle`, "PATCH")); }} />
                        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setEditing({ task: t })}>
                          <span className={cn("block font-medium", t.done && "text-muted line-through")}>{t.title}</span>
                          <span className="block truncate text-xs text-muted">
                            {[t.dueDate && `Due ${day(t.dueDate)}`, t.events.length === 1 && labelOf(EVENTS, t.events[0]), nameOf(team.rows, t.assigneeId), t.notes].filter(Boolean).join(" · ")}
                          </span>
                        </button>
                        {!t.done && t.dueDate && toDay(t.dueDate) < today && <Badge variant="bad">Overdue</Badge>}
                        {!t.done && t.priority === "high" && <Badge variant="solid">High</Badge>}
                      </li>
                    ))}
                  </ul>
                </Card>
              ))}
            </>
          )}
        </div>
      </Loaded>
      {editing && <TaskDialog task={editing.task} onClose={() => setEditing(undefined)} />}
    </PageLayout>
  );
}
