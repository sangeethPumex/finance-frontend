"use client";

import dynamic from "next/dynamic";
import { MapPin } from "@phosphor-icons/react";
import { type Txn, type TxnFilter, useTransactions, useTxnName } from "@/lib/api";
import { hasLocation } from "@/lib/txn";
import { EmptyState } from "../molecules";
import { MapLoading } from "./transaction-detail";

const TxnClusterMap = dynamic(() => import("./txn-map").then((m) => m.TxnClusterMap), { ssr: false, loading: () => <MapLoading className="h-[60dvh] w-full" /> });

const MAX = 1000; // the most the list route returns

/** The "Map view" of the transactions page: every payment with a place that matches the filters, on one map. */
export function TransactionsMap({ filter, onOpen }: { filter: TxnFilter; onOpen: (t: Txn) => void }) {
  const q = useTransactions({ ...filter, has_location: true }, MAX);
  const nameOf = useTxnName();
  const located = (q.data ?? []).filter(hasLocation);
  if (q.isLoading) return <MapLoading className="h-[60dvh] w-full" />;
  if (!located.length) return <EmptyState icon={MapPin}>No transactions with a location match these filters</EmptyState>;
  return (
    <>
      <div className="h-[60dvh] min-h-80 w-full"><TxnClusterMap txns={located} nameOf={nameOf} onOpen={onOpen} /></div>
      {located.length >= MAX && <p className="mt-2 text-[12px] text-muted">Showing the latest {MAX}. Narrow the filters to see older ones.</p>}
    </>
  );
}
