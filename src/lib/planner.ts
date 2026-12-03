// Wedding planner API. One shared set of data; money is integer paise; dates are ISO instants; replies are plain JSON; errors are {error}.
// The backend serves these under /planner (same routes as the old planner-be, without its {data} wrapper):
//   GET dashboard · GET,PATCH settings · GET me/team · GET,POST admin/users · PATCH admin/users/:id
//   GET,POST + PATCH,DELETE /:id for categories, expenses, vendors, tasks, shopping, guests, hotels, gifts, inspo, splits, receipts
//   PATCH tasks/:id/toggle · POST tasks/seed-defaults · POST shopping/:id/convert-to-expense {categoryId?}
//   POST guests/import {csv} -> ImportResult · GET guests/export (CSV) · GET export?format=xlsx|csv
//   POST hotels/:id/rooms · PATCH,DELETE hotels/:id/rooms/:roomId · POST hotels/:id/rooms/:roomId/assign {guestIds}
//   POST splits/:id/repayments · DELETE splits/:id/repayments/:repaymentId
//   POST inspo/preview {url} -> {title,imageUrl} · POST receipts/upload-url -> {uploadUrl,s3Key} · GET receipts/:id/view-url -> {url,mimeType}
//   POST ai/chat {messages} -> streamed text
// Lists return every row; the pages search, filter and total them here. The server fills balancePaise, vendor totals and split balances.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "./api";
import type { Option } from "./planner-form";

export type EventKey = "wedding" | "reception";
export type EventOrBoth = EventKey | "both";
export type Category = { id: string; name: string; budgetPaise: number; order: number };
export type Person = { id: string; name: string; side: "bride" | "groom"; active: boolean };
export type Settings = { coupleNames: string; events: Record<EventKey, { date?: string | null; time?: string; venue?: string; address?: string }>; totalBudgetPaise: number };
export type Expense = {
  id: string; item: string; categoryId?: string | null; event: EventOrBoth; vendorId?: string | null;
  estimatedPaise: number; actualPaise: number; advancePaise: number; paidPaise: number; balancePaise: number;
  status: "planned" | "booked" | "partially_paid" | "paid"; paidBy?: string | null; paymentMode?: string | null;
  date?: string | null; dueDate?: string | null; notes: string; kind?: "expense" | "incoming"; receivedPaise?: number;
};
export type Vendor = {
  id: string; name: string; categoryId?: string | null; events: EventKey[]; contactName: string; phone: string; whatsapp: string;
  email: string; website: string; instagram: string; totalPaise: number; paidPaise: number; balancePaise: number;
  status: "considering" | "shortlisted" | "booked" | "rejected"; rating: number; notes: string;
};
export type Task = { id: string; title: string; notes: string; events: EventKey[]; timeframe: string; dueDate?: string | null; assigneeId?: string | null; priority: "low" | "medium" | "high"; done: boolean };
export type ShoppingItem = {
  id: string; name: string; category: string; forWhom: string; event: EventOrBoth; estimatedPaise: number; actualPaise: number;
  store: string; link: string; imageUrl: string; status: "to_buy" | "ordered" | "bought"; notes: string; expenseId?: string | null;
};
export type Rsvp = "pending" | "yes" | "no" | "maybe";
export type Guest = {
  id: string; name: string; side: "bride" | "groom" | "both"; group: string; phone: string; email: string; events: EventKey[];
  rsvp: Record<EventKey, Rsvp>; adults: number; kids: number; food: string; needsAccommodation: boolean; invitationSent: boolean; notes: string;
};
export type ImportResult = { imported: number; skipped: number; errors: { line: number; message: string }[] };
export type Room = {
  id: string; label: string; type: string; capacity: number; adults: number; kids: number; infants: number; mealPlan: string;
  bookingId: string; bookedBy: string; expiresOn?: string | null; ratePaise: number; totalPaise: number; guestIds: string[]; occupantNames: string[];
};
export type Hotel = {
  id: string; name: string; address: string; mapUrl: string; contact: string; checkIn?: string | null; checkOut?: string | null;
  roomsBooked: number; totalPaise: number; advancePaise: number; confirmationNo: string; rooms: Room[];
};
export type Gift = { id: string; guestId?: string | null; giverName: string; event: EventKey; type: string; amountPaise: number; description: string; receivedBy?: string | null; thankYouSent: boolean; notes: string };
export type Inspo = { id: string; title: string; url: string; imageUrl: string; tags: string[]; event?: EventKey | null; favourite: boolean; notes: string };
export type Receipt = { id: string; fileName: string; mimeType: string; sizeBytes: number; expenseId?: string | null; createdAt: string };
export type Split = {
  id: string; title: string; event: EventOrBoth; date?: string | null; paidBy?: string | null; totalPaise: number; expenseId?: string | null; notes: string;
  items: { label: string; forName: string; amountPaise: number; owedBy: string }[];
  repayments: { id: string; fromName: string; amountPaise: number; writeOffPaise: number; date?: string | null }[];
  balances: { name: string; owedPaise: number; repaidPaise: number; writeOffPaise: number; outstandingPaise: number }[];
};

const opts = (pairs: string): Option[] => pairs.split("|").map((p) => { const [value, label] = p.split(":"); return { value, label }; });
export const EVENTS = opts("wedding:Wedding|reception:Reception");
export const EVENTS_OR_BOTH = [...EVENTS, ...opts("both:Both events")];
export const EXPENSE_STATUSES = opts("planned:Planned|booked:Booked|partially_paid:Part paid|paid:Paid");
export const PAYMENT_MODES = opts("upi:UPI|cash:Cash|card:Card|bank_transfer:Bank transfer|other:Other");
export const VENDOR_STATUSES = opts("considering:Considering|shortlisted:Shortlisted|booked:Booked|rejected:Rejected");
export const TIMEFRAMES = ["12+ months", "6–12 months", "3–6 months", "1–3 months", "last month", "last week", "day of", "after"].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }));
export const PRIORITIES = opts("low:Low|medium:Medium|high:High");
export const SHOPPING_CATEGORIES = opts("attire:Attire|jewellery:Jewellery|return_gifts:Return gifts|decor:Decor|beauty:Beauty|other:Other");
export const SHOPPING_STATUSES = opts("to_buy:To buy|ordered:Ordered|bought:Bought");
export const SIDES = opts("bride:Bride's side|groom:Groom's side|both:Both");
export const RSVPS = opts("pending:Pending|yes:Yes|maybe:Maybe|no:No");
export const FOODS = opts("veg:Veg|non_veg:Non-veg|jain:Jain|vegan:Vegan");
export const GIFT_TYPES = opts("cash:Cash|gold:Gold|silver:Silver|item:Item|voucher:Voucher|other:Other");
export const labelOf = (options: Option[], value?: string | null) => options.find((o) => o.value === value)?.label ?? "";
export const choices = (rows: { id: string; name: string }[]) => rows.map((r) => ({ value: r.id, label: r.name }));

export const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "—");
export const matches = (q: string, ...texts: (string | undefined | null)[]) => !q.trim() || texts.join(" ").toLowerCase().includes(q.trim().toLowerCase());
export const webHref = (v: string) => (/^https?:\/\//i.test(v) ? v : `https://${v}`);
export const telHref = (v: string) => `tel:${v.replace(/[^\d+]/g, "")}`;
/** wa.me wants the country code; bare 10-digit Indian numbers get 91. */
export const whatsappHref = (v: string) => { const d = v.replace(/\D/g, "").replace(/^0(?=\d{10}$)/, ""); return `https://wa.me/${d.length === 10 ? `91${d}` : d}`; };

export const send = <T = unknown,>(path: string, method: "POST" | "PATCH" | "DELETE", body?: unknown) => api<T>(`/planner${path}`, { method, body });
export const usePlanner = <T,>(path: string, enabled = true) => useQuery({ queryKey: ["planner", path], queryFn: () => api<T>(`/planner/${path}`), enabled });
const useRows = <T,>(path: string) => { const q = usePlanner<T[]>(path); return { ...q, rows: q.data ?? [] }; };
export const useCategories = () => useRows<Category>("categories");
export const useTeam = () => useRows<Person>("me/team");
export const useExpenses = () => useRows<Expense>("expenses");
export const useVendors = () => useRows<Vendor>("vendors");
export const useTasks = () => useRows<Task>("tasks");
export const useShopping = () => useRows<ShoppingItem>("shopping");
export const useGuests = () => useRows<Guest>("guests");
export const useHotels = () => useRows<Hotel>("hotels");
export const useGifts = () => useRows<Gift>("gifts");
export const useInspo = () => useRows<Inspo>("inspo");
export const useSplits = () => useRows<Split>("splits");
export const useReceipts = () => useRows<Receipt>("receipts");
export const nameOf = (rows: { id: string; name: string }[], id?: string | null) => rows.find((r) => r.id === id)?.name ?? "";

/** Runs a change, reports it, and refetches planner data either way. Resolves true when it worked. */
// ponytail: no optimistic updates, a toggle waits for the server; add useListCache-style edits if that feels slow.
export function useSave() {
  const qc = useQueryClient();
  return async (fn: () => Promise<unknown>, ok?: string) => {
    try { await fn(); if (ok) toast.success(ok); return true; }
    catch (e) { toast.error(e instanceof Error ? e.message : "Something went wrong"); return false; }
    finally { void qc.invalidateQueries({ queryKey: ["planner"] }); }
  };
}
