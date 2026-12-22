"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CreditCard, Plus } from "@phosphor-icons/react";
import { Button } from "@/components/atoms";
import { EmptyState, RowSkeleton } from "@/components/molecules";
import { CardBillsChart, CardForm, CardInsights, CardKpis, CardOutlook, CardStatementDialog, CardSummary, CardTile, RecordPaymentDialog, UpcomingPayments } from "@/components/organisms";
import { PageLayout } from "@/components/templates";
import { api, type Card, type CardInput, useAct, useCardAnalytics, useCardBills, useCards, useCopilot } from "@/lib/api";
import { exposure, insights, spending } from "@/lib/card-insights";

function Cards() {
  const open = useSearchParams().get("card"); // from a transaction's card link: open that card's details
  const q = useCards();
  const bills = useCardBills().data ?? [];
  const analytics = useCardAnalytics().data;
  const advice = useCopilot().data?.cardAdvice ?? [];
  const act = useAct();
  const [saving, setSaving] = useState(false);
  // undefined = closed, null = adding, Card = editing
  const [form, setForm] = useState<Card | null | undefined>(undefined);
  const [uploading, setUploading] = useState<Card>();
  const [paying, setPaying] = useState<Card>();
  const cards = q.data ?? [];

  const x = exposure(cards), spend = spending(bills), list = insights(cards, x, spend, advice, analytics);

  const save = (input: CardInput) => {
    setSaving(true);
    act(() => (form ? api(`/cards/${form.id}`, { method: "PATCH", body: input }) : api("/cards", { method: "POST", body: input })), {
      ok: form ? "Card updated" : "Card added", onDone: () => setForm(undefined), onSettled: () => setSaving(false),
    });
  };

  const hasChart = bills.length > 0 && !!spend.last;
  return (
    <PageLayout title="Credit Cards" icon={CreditCard} error={q.error} action={<Button icon={Plus} disabled={!q.isSuccess} onClick={() => setForm(null)}>Add card</Button>}>
      {!q.isLoading && cards.length > 0 && <CardSummary x={x} s={spend} />}
      {(q.isLoading || cards.length > 0) && <CardKpis x={x} s={spend} loading={q.isLoading} />}

      {cards.length > 0 && (
        <div className={hasChart ? "mt-6 grid items-start gap-4 xl:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]" : "mt-6"}>
          {hasChart && <CardBillsChart bills={bills} cards={cards} spend={spend} />}
          <UpcomingPayments x={x} />
        </div>
      )}

      {analytics && cards.length > 0 && <CardOutlook a={analytics} />}

      <CardInsights items={list} onUpload={setUploading} onPay={setPaying} />

      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {q.isLoading ? (
          <><RowSkeleton /><RowSkeleton /><RowSkeleton /></>
        ) : cards.length === 0 ? (
          <div className="border border-line py-10 md:col-span-2 xl:col-span-3">
            <EmptyState icon={CreditCard}>Add your credit cards and pay-later lines to see limits, billing dates and what each one has spent.</EmptyState>
            <div className="mt-4 flex justify-center"><Button icon={Plus} onClick={() => setForm(null)}>Add your first card</Button></div>
          </div>
        ) : (
          cards.map((c) => <CardTile key={c.id} card={c} bills={bills} defaultOpen={c.id === open} onEdit={() => setForm(c)} onUpload={() => setUploading(c)} onPay={() => setPaying(c)} />)
        )}
      </div>

      {paying && <RecordPaymentDialog card={paying} onClose={() => setPaying(undefined)} />}
      {uploading && <CardStatementDialog card={uploading} onClose={() => setUploading(undefined)} />}
      {form !== undefined && <CardForm key={form?.id ?? "new"} initial={form ?? undefined} pending={saving} onSave={save} onClose={() => setForm(undefined)} />}
    </PageLayout>
  );
}

export default function Page() {
  return <Suspense><Cards /></Suspense>;
}
