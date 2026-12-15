"use client";

import dynamic from "next/dynamic";
import { ArrowSquareOut, MapPin, Receipt } from "@phosphor-icons/react";
import { type Txn, useAccounts, useCards, useCategories, useTxnName } from "@/lib/api";
import { shortDateTime } from "@/lib/dates";
import { inr } from "@/lib/money";
import { hasLocation, isDebit, mapsUrl, signed, sourceLabel } from "@/lib/txn";
import { cn } from "@/lib/cn";
import { Modal, SectionTitle, Skeleton } from "../molecules";

// Leaflet needs the browser, so the map loads on the client only.
export const MapLoading = ({ className }: { className: string }) => <Skeleton className={className} />;
const TxnMap = dynamic(() => import("./txn-map").then((m) => m.TxnMap), { ssr: false, loading: () => <MapLoading className="h-64 w-full" /> });

/** Read-only details of one transaction. With a location it also shows a map, how sure the phone was, and a link to Google Maps. */
export function TransactionDetail({ txn, onClose }: { txn: Txn; onClose: () => void }) {
  const nameOf = useTxnName();
  const accounts = useAccounts().data ?? [], cards = useCards().data ?? [], cats = useCategories().data ?? [];
  const debit = isDebit(txn);
  const rows: [string, React.ReactNode][] = [
    ["Amount", <span key="a" className={cn("num font-medium", debit === false ? "text-gain" : debit ? "text-loss" : "text-sub")}>{signed(txn) > 0 ? "+" : ""}{inr(signed(txn))}</span>],
    ["Account", sourceLabel(txn, accounts, cards)],
    ["Category", cats.find((c) => c.id === txn.category_id)?.name ?? "—"],
    ["Type", txn.type.replace(/_/g, " ")],
    ...(txn.note ? [["Note", txn.note] as [string, string]] : []),
    ...(txn.ref ? [["Reference", txn.ref] as [string, string]] : []),
  ];
  return (
    <Modal title={nameOf(txn)} subtitle={shortDateTime(txn.received_at ?? txn.occurred_at)} icon={Receipt} onClose={onClose}>
      <dl className="space-y-2 text-[13px]">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-4">
            <dt className="text-[11px] uppercase tracking-wide text-faint">{k}</dt>
            <dd className="min-w-0 text-right text-sub">{v}</dd>
          </div>
        ))}
      </dl>
      {hasLocation(txn) && (
        <div className="mt-5">
          <SectionTitle icon={MapPin}>Location</SectionTitle>
          <div className="h-64 w-full"><TxnMap lat={txn.lat} lng={txn.lng} accuracyM={txn.accuracy_m} /></div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
            <span>{txn.accuracy_m != null ? `Accurate to about ${txn.accuracy_m} m` : "Accuracy not known"}</span>
            <a href={mapsUrl(txn.lat, txn.lng)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-info hover:underline">Open in Google Maps<ArrowSquareOut size={13} /></a>
          </div>
        </div>
      )}
    </Modal>
  );
}
