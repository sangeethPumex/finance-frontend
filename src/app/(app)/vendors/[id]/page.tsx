"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CalendarBlank, CurrencyInr, MapPin, Receipt, Storefront, TrendDown, TrendUp } from "@phosphor-icons/react";
import { Card, EmptyState, RowSkeleton, StatCard, StatSkeleton } from "@/components/molecules";
import { TransactionDetail, TransactionsTable, VendorProfileDialog } from "@/components/organisms";
import { PageLayout } from "@/components/templates";
import { type Txn, useAccounts, useCards, useCategories, useTransactions, useVendors, vendorPhotoUrl } from "@/lib/api";
import { inr } from "@/lib/money";
import { isSpend, mapsUrl } from "@/lib/txn";
import { vendorStats } from "@/lib/vendor-stats";

const MAX = 1000; // the most the list route returns
const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
const whole = (paise: number) => inr(Math.round(paise / 100) * 100);

/** One merchant: what it has cost, how often you go, and whether the usual payment is creeping up. */
export default function VendorPage() {
  const { id } = useParams<{ id: string }>();
  const vendor = (useVendors().data ?? []).find((v) => v.id === id);
  const q = useTransactions({ vendor_id: id }, MAX);
  const accounts = useAccounts().data ?? [], cards = useCards().data ?? [], categories = useCategories().data ?? [];
  const [open, setOpen] = useState<Txn | null>(null);
  const all = q.data ?? [];
  const st = vendorStats(all.filter(isSpend).map((t) => ({ paise: t.amount_paise, at: t.received_at ?? t.occurred_at })));
  const category = categories.find((c) => c.id === vendor?.category_id)?.name;
  const max = Math.max(...(st?.months.map((m) => m.avg) ?? []), 1);
  const up = (st?.trendPct ?? 0) > 0;

  return (
    <PageLayout title={vendor?.name ?? "Merchant"} icon={Storefront} description={category} error={q.error}>
      <Link href="/vendors" className="-mt-4 mb-5 inline-flex items-center gap-1.5 text-[12px] font-medium text-muted hover:text-ink"><ArrowLeft size={13} weight="bold" />All vendors</Link>

      {vendor && (
        <div className="mb-6 flex flex-wrap items-start gap-5">
          {vendor.has_photo && <img src={vendorPhotoUrl(vendor.id)} alt={vendor.name} className="max-h-48 max-w-full border border-line object-cover sm:max-w-xs" />}
          <div className="min-w-0 flex-1 basis-64">
            <p className="whitespace-pre-line text-[13px] text-ink">{vendor.description || <span className="text-muted">No description yet.</span>}</p>
            <div className="mt-3"><VendorProfileDialog vendor={vendor} /></div>
          </div>
        </div>
      )}

      {q.isLoading ? <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <StatSkeleton key={i} />)}</div> : !st ? (
        <EmptyState icon={Storefront}>No spending recorded with this merchant yet</EmptyState>
      ) : <>
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <StatCard label="Total spent" icon={CurrencyInr} value={whole(st.total)} sub={`${new Date(st.first).toLocaleDateString("en-IN", { month: "short", year: "numeric" })} to ${new Date(st.last).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}`} />
          <StatCard label="Average ticket" icon={Receipt} value={whole(st.avg)} sub="Per payment" />
          <StatCard label="Frequency" icon={CalendarBlank} value={`${st.count} visit${st.count === 1 ? "" : "s"}`} sub={st.gapDays === null ? "Only one so far" : `About ${st.perMonth.toFixed(1)} a month, every ${Math.max(1, Math.round(st.gapDays))} day${Math.round(st.gapDays) <= 1 ? "" : "s"}`} />
          <StatCard label="Price trend" icon={up ? TrendUp : TrendDown} tone={st.trendPct === null ? "neutral" : up ? "bad" : "good"}
            value={st.trendPct === null ? "—" : `${up ? "+" : "−"}${Math.abs(st.trendPct).toFixed(0)}%`} sub={st.trendPct === null ? "Needs 4 months of history" : "Last 3 months against earlier"} />
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          <Card title="Average ticket by month" className="lg:col-span-2">
            <div className="flex h-44 items-end gap-2" role="img" aria-label="Average payment per month">
              {st.months.map((m) => (
                <div key={m.month} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${monthName(m.month)}: ${whole(m.avg)} average over ${m.count} payment${m.count === 1 ? "" : "s"}, ${whole(m.total)} in all`}>
                  <span className="text-[11px] text-muted tabular-nums">{whole(m.avg)}</span>
                  <div className="w-full bg-ink" style={{ height: `${Math.max((m.avg / max) * 100, 2)}%` }} />
                  <span className="text-[11px] text-muted">{monthName(m.month)}</span>
                </div>
              ))}
            </div>
          </Card>
          <Card title="Where">
            {vendor?.lat != null && vendor.lng != null
              ? <a href={mapsUrl(vendor.lat, vendor.lng)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-[13px] font-medium text-info hover:underline"><MapPin size={16} weight="fill" />Open in Google Maps</a>
              : <p className="text-[13px] text-muted">No fixed location. Add one with Edit details above and its payments show on the map.</p>}
          </Card>
        </div>
      </>}

      <h3 className="mb-2 mt-8 text-[14px] font-semibold text-ink">Payments</h3>
      {q.isLoading ? <RowSkeleton /> : <TransactionsTable txns={all} accounts={accounts} cards={cards} categories={categories} emptyText="No payments yet" onOpen={setOpen} />}
      {all.length >= MAX && <p className="mt-3 text-center text-[12px] text-muted">Totals use the latest {MAX} payments.</p>}
      {open && <TransactionDetail key={open.id} txn={open} onClose={() => setOpen(null)} />}
    </PageLayout>
  );
}
