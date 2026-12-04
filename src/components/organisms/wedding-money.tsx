"use client";

import { Card, StatCard } from "../molecules";
import { inr } from "@/lib/money";
import { shortDate, type WeddingReport } from "@/lib/wedding-finance";

const months = (days: number) => (days < 45 ? `${days} days` : `${Math.round(days / 30.4)} months`);

export function WeddingHeadlines({ r }: { r: WeddingReport }) {
  const short = r.gapPaise < 0;
  return (
    <div className="space-y-4">
      {r.missing.length > 0 && <p role="alert" className="border border-warn bg-warn-bg px-5 py-3 text-[13px] text-warn">{r.missing.join(" and ")}&apos;s figures couldn&apos;t be read, so these totals are incomplete.</p>}
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Still to pay" value={inr(r.toPayPaise)} href="/wedding/expenses"
          sub={r.wedding.familyPaise > 0 ? `${inr(r.unpaidPaise)} unpaid, less ${inr(r.wedding.familyPaise)} expected from family` : `${inr(r.wedding.bookedUnpaidPaise)} booked · ${inr(r.wedding.plannedUnpaidPaise)} only planned`} />
        <StatCard label={short ? "Funding gap" : "Funding surplus"} tone={short ? "bad" : "good"} value={inr(Math.abs(r.gapPaise))}
          sub={`Cash ${inr(r.cashPaise)} − to pay − ${inr(r.billsPaise)} bills in 90 days − ${inr(r.bufferPaise)} buffer`} />
        <StatCard label="Save per month" tone={r.savePerMonthPaise > 0 ? "warn" : "neutral"} value={r.savePerMonthPaise > 0 ? inr(r.savePerMonthPaise) : "–"}
          sub={!r.eventDate ? "Set the wedding date in wedding settings" : r.savePerMonthPaise > 0 ? `Closes the gap in the ${months(r.daysLeft)} to ${shortDate(r.eventDate)}` : `Nothing extra needed · ${shortDate(r.eventDate)} is ${months(r.daysLeft)} away`} />
      </div>
    </div>
  );
}

/** Cash projected day by day, with a zero line so a shortfall shows below it. */
export function CashForecast({ r, className }: { r: WeddingReport; className?: string }) {
  const values = r.forecast.map((p) => p.paise);
  const min = Math.min(0, ...values), max = Math.max(1, ...values), n = Math.max(values.length - 1, 1);
  const y = (v: number) => 38 - ((v - min) / (max - min)) * 36;
  const end = r.forecast[r.forecast.length - 1], low = r.forecast.findIndex((p) => p.date === r.lowest.date);
  return (
    <Card title={r.eventDate ? "Cash forecast to the wedding" : "Cash forecast, 90 days"} className={className}>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" className="h-48 w-full"
        aria-label={`Cash from ${inr(r.cashPaise)} today to ${inr(end?.paise ?? 0)}; lowest ${inr(r.lowest.paise)} on ${shortDate(r.lowest.date)}`}>
        <line x1="0" x2="100" y1={y(0)} y2={y(0)} stroke="var(--color-loss)" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        <polyline points={values.map((v, i) => `${(i / n) * 100},${y(v)}`).join(" ")} fill="none" stroke="var(--color-ink)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        {low >= 0 && <line x1={(low / n) * 100} x2={(low / n) * 100} y1="0" y2="40" stroke="var(--color-warn)" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
      </svg>
      <div className="mt-2 flex justify-between text-xs text-muted"><span>Today</span><span>{end && shortDate(end.date)}</span></div>
      <p className="num mt-3 text-[13px]">
        Lowest <strong className={r.lowest.paise < 0 ? "text-loss" : ""}>{inr(r.lowest.paise)}</strong> on {shortDate(r.lowest.date)} · ends at <strong>{inr(end?.paise ?? 0)}</strong>
      </p>
      <p className="mt-1 text-xs text-muted">
        Salaries in; EMIs, SIPs, bills, wedding dues and a usual day&apos;s spending out. Dues without a date are placed on the wedding day{r.wedding.familyPaise > 0 && "; family money is assumed to cover an equal share of each due"}.
        {r.beyondForecastPaise > 0 && ` ${inr(r.beyondForecastPaise)} falls due after this chart ends.`}
      </p>
    </Card>
  );
}
