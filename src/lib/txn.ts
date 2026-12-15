import type { Account, Card, Txn } from "@/lib/api";
import { bankName } from "@/lib/banks";

const OUT = ["expense", "atm", "emi", "card_bill_payment"];
const IN = ["income", "refund"];

/** True when money left the account. Direction wins; older rows fall back to type. */
export function isDebit(t: Txn): boolean | null {
  if (t.direction) return t.direction === "debit";
  if (OUT.includes(t.type)) return true;
  if (IN.includes(t.type)) return false;
  return null;
}

export const signed = (t: Txn) => (isDebit(t) === false ? t.amount_paise : -t.amount_paise);

/** Counts toward "spent": real spending, not transfers or card bill payments. */
export const isSpend = (t: Txn) => ["expense", "atm", "emi"].includes(t.type) && isDebit(t) !== false;

export const vendorLabel = (t: Txn) => t.raw_vendor || t.upi_id || "Unknown";

/** True when the phone sent a place for this payment. Both coordinates come together; 0 is a real value, so test for null. */
export const hasLocation = (t: Txn): t is Txn & { lat: number; lng: number } => t.lat != null && t.lng != null;

export const mapsUrl = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

export function sourceLabel(t: Txn, accounts: Account[], cards: Card[]): string {
  const a = accounts.find((x) => x.id === t.account_id);
  if (a) return a.name;
  const c = cards.find((x) => x.id === t.card_id);
  if (c) return c.name;
  return t.bank ? bankName(t.bank) : "—";
}
