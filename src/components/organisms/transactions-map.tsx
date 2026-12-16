"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { MapPin } from "@phosphor-icons/react";
import { type Txn, type TxnFilter, useTransactions, useTxnName } from "@/lib/api";
import { inr } from "@/lib/money";
import { type Place, placesOf } from "@/lib/places";
import { hasLocation, isSpend } from "@/lib/txn";
import { EmptyState, Tabs } from "../molecules";
import { MapLoading } from "./transaction-detail";

const TxnClusterMap = dynamic(() => import("./txn-map").then((m) => m.TxnClusterMap), { ssr: false, loading: () => <MapLoading className="h-[60dvh] w-full" /> });

const SpendMap = dynamic(() => import("./txn-map").then((m) => m.SpendMap), { ssr: false, loading: () => <MapLoading className="h-[60dvh] w-full" /> });

const MAX = 1000;
const MODES = [{ value: "pins", label: "Pins" }, { value: "heat", label: "Spend heat" }] as const;
const spentAt = (p: Place) => `Spent ${inr(p.paise)} at ${p.name} across ${p.visits} visit${p.visits === 1 ? "" : "s"}`;
const PlaceName = ({ p }: { p: Place }) => (p.vendorId ? <Link href={`/vendors/${p.vendorId}`} className="font-semibold text-ink hover:underline">{p.name}</Link> : <span className="font-semibold text-ink">{p.name}</span>);
const Others = ({ p }: { p: Place }) => (p.others > 0 ? <span className="text-muted"> +{p.others} other payee{p.others === 1 ? "" : "s"}</span> : null);
 // the most the list route returns

/** The "Map view" of the transactions page: every payment with a place that matches the filters, on one map. */
export function TransactionsMap({ filter, onOpen }: { filter: TxnFilter; onOpen: (t: Txn) => void }) {
  const q = useTransactions({ ...filter, has_location: true }, MAX);
  const nameOf = useTxnName();
  const [mode, setMode] = useState<(typeof MODES)[number]["value"]>("pins");
  const located = (q.data ?? []).filter(hasLocation);
  // Spend only: money in, transfers and card bill payments are not where your money went.
  const places = placesOf(located.filter(isSpend).map((t) => ({ lat: t.lat, lng: t.lng, paise: t.amount_paise, name: nameOf(t), vendorId: t.vendor_id })));
  if (q.isLoading) return <MapLoading className="h-[60dvh] w-full" />;
  if (!located.length) return <EmptyState icon={MapPin}>No transactions with a location match these filters</EmptyState>;
  return (
    <>
      <div className="mb-3"><Tabs value={mode} onChange={setMode} items={[...MODES]} /></div>
      {mode === "pins" ? (
        <div className="h-[60dvh] min-h-80 w-full"><TxnClusterMap txns={located} nameOf={nameOf} onOpen={onOpen} /></div>
      ) : !places.length ? <EmptyState icon={MapPin}>No spending with a location matches these filters</EmptyState> : <>
        <div className="h-[60dvh] min-h-80 w-full">
          <SpendMap places={places} popup={(p) => <div className="min-w-40 space-y-1 text-[13px]"><p><PlaceName p={p} /><Others p={p} /></p><p>{spentAt(p)}</p></div>} />
        </div>
        <h3 className="mb-2 mt-6 text-[14px] font-semibold text-ink">Frequent places</h3>
        <ol className="divide-y divide-line border-y border-line text-[13px]">
          {places.slice(0, 8).map((p, i) => (
            <li key={`${p.lat},${p.lng}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5">
              <span className="w-5 text-muted tabular-nums">{i + 1}</span>
              <span><PlaceName p={p} /><Others p={p} /></span>
              <span className="text-sub tabular-nums">{spentAt(p).replace(` at ${p.name}`, "")}</span>
            </li>
          ))}
        </ol>
      </>}
      {located.length >= MAX && <p className="mt-2 text-[12px] text-muted">Showing the latest {MAX}. Narrow the filters to see older ones.</p>}
    </>
  );
}
