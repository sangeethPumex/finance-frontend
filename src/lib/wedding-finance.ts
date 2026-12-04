// The wedding set against both people's money, worked out by the backend (GET /wedding-finance). Money is paise, dates are YYYY-MM-DD (IST).
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

export type ForecastPoint = { date: string; paise: number };
export type WeddingReport = {
  wedding: {
    budgetPaise: number; familyPaise: number; paidPaise: number; bookedUnpaidPaise: number; plannedUnpaidPaise: number; forecastPaise: number;
    overruns: { name: string; budgetPaise: number; forecastPaise: number }[]; paidBy: { name: string; paise: number }[];
    splitOwedPaise: number; cashGiftsPaise: number; shoppingPaise: number; confirmedHeads: number; undatedCount: number; undatedPaise: number;
    rooms: number; guestsNeedingRoom: number; guestsUnassigned: number;
  };
  eventDate?: string; daysLeft: number;
  unpaidPaise: number; toPayPaise: number; cashPaise: number; billsPaise: number; bufferPaise: number; gapPaise: number; savePerMonthPaise: number;
  runwayAfterDays: number; netWorthPaise: number; netWorthAfterPaise: number; weddingThisMonthPaise: number;
  costPerGuestPaise: number; giftRecoveryPct: number; estimateAccuracyPct: number; beyondForecastPaise: number;
  forecast: ForecastPoint[]; lowest: ForecastPoint;
  calendar: { date: string; title: string; paise: number; kind: string; overdue?: boolean }[];
  ladder: { name: string; paise: number; cumulativePaise: number; needed: boolean }[];
  missing: string[];
};

export const useWeddingFinance = () => useQuery({ queryKey: ["wedding-finance"], queryFn: () => api<WeddingReport>("/wedding-finance"), staleTime: 30_000 });

export type LinkedPayment = { id: string; payee: string; at: string; paise: number };
/** The signed-in user's own bank payments linked to one wedding expense. */
export const useLinkedPayments = (expenseId: string) =>
  useQuery({ queryKey: ["wedding-links", expenseId], queryFn: () => api<LinkedPayment[]>(`/wedding-links?expense_id=${expenseId}`) });
/** Per expense, what everyone's linked payments add up to. */
export const useLinkedTotals = () => useQuery({ queryKey: ["wedding-links", "totals"], queryFn: () => api<Record<string, number>>("/wedding-links/amounts") });

export const shortDate = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
