import { ArrowDown, Coins, HandCoins, Lock, PiggyBank, ShieldCheck, Wallet } from "@phosphor-icons/react";
import { inr } from "@/lib/money";
import type { Summary } from "@/lib/budget-plan";
import { Card, StatCard } from "../molecules";

/** The month at a glance. Expected extra uses each line's expected amount; safe extra uses the HIGH end of every uncertain line, and is the only part to spend now. */
export function BudgetSummary({ s, a, b }: { s: Summary; a: string; b: string }) {
  const tone = (v: number) => (v < 0 ? "bad" : "good") as "bad" | "good";
  return (
    <div className="space-y-4">
      {s.deficit && (
        <div role="status" className="border border-loss bg-loss-bg px-5 py-3 text-[13px] text-loss">
          This plan is {inr(-s.expected_extra_paise)} short even if every estimate lands as expected. Trim a flexible line or move income in.
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-3">
        <StatCard label="Income" value={inr(s.income_paise)} icon={Wallet} sub={`${a} ${inr(s.a_income_paise)} · ${b} ${inr(s.b_income_paise)}`} />
        <StatCard label="Committed" value={inr(s.committed_paise)} icon={Lock} sub="Commitments and card dues" />
        <StatCard label="Planned spending" value={inr(s.spending_paise)} icon={ArrowDown} sub={s.buffer_paise > 0 ? `Includes ${inr(s.buffer_paise)} for small spends` : "Day-to-day, flexible and wedding"} />
        <StatCard label="Savings & investments" value={inr(s.investment_paise)} icon={PiggyBank} tone="info" sub="SIPs and goals, apart from spending" />
        <StatCard label="Extra cash, expected" value={inr(s.expected_extra_paise)} icon={Coins} tone={tone(s.expected_extra_paise)} sub="If every estimate lands as expected" />
        <StatCard label="Extra cash, safe" value={inr(s.safe_extra_paise)} icon={ShieldCheck} tone={tone(s.safe_extra_paise)} sub="Even if uncertain lines come in high. Allocate only this" />
      </div>
      <Card title="Who pays what" icon={HandCoins} padding="sm">
        <div className="grid gap-3 sm:grid-cols-2">
          {[[a, s.a_income_paise, s.a_out_paise], [b, s.b_income_paise, s.b_out_paise]].map(([name, income, out]) => (
            <div key={name as string} className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className="min-w-0 truncate font-semibold">{name}</span>
              <span className="num text-right text-sub">carries <b className="text-ink">{inr(out as number)}</b> · earns {inr(income as number)}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
