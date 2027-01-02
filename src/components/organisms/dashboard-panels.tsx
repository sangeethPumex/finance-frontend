"use client";

import Link from "next/link";
import { Bank } from "@phosphor-icons/react";
import type { Account } from "@/lib/api";
import { bankName } from "@/lib/banks";
import { cn } from "@/lib/cn";
import { inr } from "@/lib/money";
import { BankLogo } from "../atoms";
import { Card, EmptyState } from "../molecules";

const SHADES = ["bg-primary", "bg-primary/70", "bg-primary/45", "bg-primary/25", "bg-primary/12"];
const shade = (i: number) => SHADES[Math.min(i, SHADES.length - 1)];

/** Where the money sits: total, one bar split by account, and each account's share. */
export function AccountBalances({ accounts, className }: { accounts: Account[]; className?: string }) {
  const part = (a: Account) => Math.max(a.balance_paise, 0);
  const total = accounts.reduce((s, a) => s + part(a), 0);
  const rows = [...accounts].sort((a, b) => b.balance_paise - a.balance_paise);
  return (
    <Card title="Where your money sits" icon={Bank} className={className}>
      {accounts.length === 0 ? (
        <EmptyState icon={Bank}>No accounts yet</EmptyState>
      ) : (
        <>
          <div className="text-[12px] text-muted">Total available balance</div>
          <div className="num mt-1 text-[30px] font-semibold leading-none">{inr(total)}</div>
          <div className="mt-4 flex h-2.5 gap-px bg-surface" aria-hidden>
            {total > 0 && rows.map((a, i) => <div key={a.id} className={shade(i)} style={{ width: `${(part(a) / total) * 100}%` }} />)}
          </div>
          <ul className="mt-4 divide-y divide-line-soft">
            {rows.map((a, i) => (
              <li key={a.id} className="flex items-center gap-3 py-2.5">
                <span className={cn("size-2.5 shrink-0", shade(i))} aria-hidden />
                <BankLogo bank={a.bank} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-medium">{a.name}</div>
                  <div className="num text-[12px] text-muted">{total > 0 ? `${((part(a) / total) * 100).toFixed(1)}% of total` : bankName(a.bank)}</div>
                </div>
                <div className="num text-[14px] font-semibold">{inr(a.balance_paise)}</div>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-[12px] text-muted">
            <span>{accounts.length} account{accounts.length === 1 ? "" : "s"}</span>
            <Link href="/accounts" className="font-medium text-ink underline underline-offset-2">Manage accounts</Link>
          </div>
        </>
      )}
    </Card>
  );
}
