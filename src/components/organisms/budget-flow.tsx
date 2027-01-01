"use client";

import Link from "next/link";
import { Plus } from "@phosphor-icons/react";
import { inr } from "@/lib/money";
import { accountLabel, moneyFlow, shareOf, type Account, type Bucket, type Line, type Member, type Plan, type Row, type Vendor, type Who } from "@/lib/budget-plan";
import type { Category } from "@/lib/api";
import { Button, Select } from "../atoms";
import { Card } from "../molecules";

/** Salary to accounts to payees: what to move where once the salary is in, and what each account then pays. */
export function BudgetFlow({ plan, rows, who, members, accounts, cats, vendors, readOnly, full, onSalaryAccount, onEdit, onOpen, onAdd }: {
  plan: Plan; rows: Row[]; who: Who; members: Member[]; accounts: Account[]; cats: Category[]; vendors: Vendor[]; readOnly: boolean; full: boolean;
  onSalaryAccount: (slot: "a" | "b", accountId: string | null) => void;
  onEdit: (id: string, patch: Partial<Line>) => void; onOpen: (id: string) => void; onAdd: (bucket?: Bucket, accountId?: string | null) => void;
}) {
  const flow = moneyFlow(plan, rows, who, members);
  const label = new Map(accounts.map((a) => [a.id, accountLabel(a)]));
  const cat = new Map(cats.map((c) => [c.id, c.name])), vendor = new Map(vendors.map((v) => [v.id, v.name]));
  const adds = !readOnly && !full;

  const options = (none: string) => (
    <>
      <option value="">{none}</option>
      {accounts.map((a) => <option key={a.id} value={a.id}>{accountLabel(a)}</option>)}
    </>
  );
  const list = (items: Row[], assign = false) => items.map((r) => {
    const l = r.line;
    const to = [(l.vendor_id && vendor.get(l.vendor_id)) || "", (l.category_id && cat.get(l.category_id)) || ""].filter(Boolean).join(" · ");
    return (
      <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line-soft py-2 text-[13px] last:border-0">
        <button type="button" onClick={() => onOpen(l.id)} className="min-w-0 flex-1 text-left">
          <span className="block truncate font-medium text-ink">{l.name || "Unnamed line"}</span>
          {to && <span className="block truncate text-[11px] text-muted">{to}</span>}
        </button>
        {assign && !readOnly && (
          <div className="w-44">
            <Select size="sm" value="" aria-label={`Pay ${l.name} from`} onChange={(e) => onEdit(l.id, { account_id: e.target.value || null })}>{options("Pay from…")}</Select>
          </div>
        )}
        <span className="num w-24 text-right font-semibold">{inr(shareOf(r, who))}</span>
      </li>
    );
  });

  const totals: [string, number, string?][] = [
    ["Income", flow.income],
    ["To move between accounts", flow.toMove],
    ["Not assigned", flow.unassignedPaise],
    ["On credit card", flow.cardPaise],
    ["Left after account payments", flow.left, flow.left < 0 ? "text-loss" : ""],
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-px border border-line bg-line lg:grid-cols-5">
        {totals.map(([k, v, tone]) => (
          <div key={k} className="bg-surface px-3 py-3 last:col-span-2 lg:last:col-span-1">
            <p className="text-[11px] text-muted">{k}</p>
            <p className={`num mt-1 text-[18px] font-semibold ${tone ?? "text-ink"}`}>{inr(v)}</p>
          </div>
        ))}
      </div>

      <Card title="Where salary lands" padding="md">
        {accounts.length === 0 ? (
          <p className="text-[13px] text-muted">No accounts to pick yet. {readOnly ? "" : <Link href="/accounts" className="font-medium text-ink underline underline-offset-2">Add your accounts</Link>}</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {members.filter((m) => who === "household" || who === m.slot).map((m) => (
              <label key={m.slot} className="block text-[12px] text-muted">
                {m.name}&apos;s salary, {inr(m.slot === "a" ? plan.income_a_paise : plan.income_b_paise)}
                <div className="mt-1">
                  <Select value={m.salary_account_id ?? ""} aria-label={`${m.name}'s salary account`} onChange={(e) => onSalaryAccount(m.slot, e.target.value || null)}>{options("Pick an account")}</Select>
                </div>
              </label>
            ))}
          </div>
        )}
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        {flow.pots.map((p) => (
          <Card key={p.accountId} title={label.get(p.accountId) ?? "Another account"} padding="md">
            <p className="num text-[13px] text-sub">
              {p.salary > 0 && <>Salary in {inr(p.salary)} · </>}
              pays {inr(p.out)}
              {p.move > 0 && <> · <b className="text-ink">move {inr(p.move)} here</b></>}
              {p.salary > p.out && <> · {inr(p.salary - p.out)} stays or moves on</>}
            </p>
            {p.rows.length > 0 && <ul className="mt-2">{list(p.rows)}</ul>}
            {adds && <Button variant="quiet" size="sm" icon={Plus} className="mt-2" onClick={() => onAdd("flexible", p.accountId)}>Add to this account</Button>}
          </Card>
        ))}
      </div>

      {(flow.unassigned.length > 0 || flow.buffer > 0) && (
        <Card title="Not assigned to an account" padding="md">
          <ul>
            {list(flow.unassigned, true)}
            {flow.buffer > 0 && (
              <li className="flex justify-between gap-3 py-2 text-[13px]"><span>Small-spend buffer</span><span className="num w-24 text-right font-semibold">{inr(flow.buffer)}</span></li>
            )}
          </ul>
        </Card>
      )}

      {flow.card.length > 0 && (
        <Card title="On credit card" padding="md">
          <p className="mb-2 text-[12px] text-muted">No account pays these now. They leave with the card bill, which you add as a Card dues line, so they are not counted twice.</p>
          <ul>{list(flow.card)}</ul>
        </Card>
      )}

      {adds && <Button size="sm" icon={Plus} onClick={() => onAdd()}>Add allocation</Button>}
    </div>
  );
}
