"use client";

import { useState } from "react";
import { Storefront } from "@phosphor-icons/react";
import { Select } from "@/components/atoms";
import { Tabs } from "@/components/molecules";
import { CreateForm, Pager, SearchBox, UnmatchedPayees, VendorsTable, type FieldDef } from "@/components/organisms";
import { PageLayout } from "@/components/templates";
import { api, NAME_KEYS, useCategories, useUnmatched, useVendorsPage, useWrite } from "@/lib/api";
import { usePaging } from "@/lib/paging";

export default function Page() {
  const unmatched = useUnmatched(), [tab, setTab] = useState<"unmatched" | "vendors">();
  const open = (unmatched.data?.clusters ?? []).reduce((n, c) => n + c.count, 0), dups = unmatched.data?.duplicates?.length ?? 0; // both come back null when empty
  // Open on what needs doing; once a tab is picked, stay there.
  const view = tab ?? (open + dups > 0 ? "unmatched" : "vendors");
  return (
    <PageLayout title="Vendors" icon={Storefront} error={unmatched.error}>
      <div className="mb-6"><Tabs value={view} onChange={setTab} items={[{ value: "unmatched", label: `Needs a vendor${unmatched.data ? ` · ${open}` : ""}` }, { value: "vendors", label: "All vendors" }]} /></div>
      {view === "unmatched" ? <UnmatchedPayees /> : <AllVendors />}
    </PageLayout>
  );
}

function AllVendors() {
  const paging = usePaging({ limit: 10 });
  const vendors = useVendorsPage(paging.req), cats = useCategories();
  const { items = [], pages = 1, total = 0 } = vendors.data ?? {};
  const add = useWrite((body: object) => api("/vendors", { method: "POST", body }), NAME_KEYS);
  const fields: FieldDef[] = [
    { name: "name", placeholder: "New vendor", required: true },
    { name: "category", type: "select", placeholder: "No category", options: (cats.data ?? []).map((c) => ({ value: c.id, label: c.name })) },
  ];
  const filtered = !!paging.req.search || Object.values(paging.filter).some(Boolean);
  return (
    <>
      {vendors.error && <p className="mb-4 text-[13px] text-loss">{vendors.error.message}</p>}
      <CreateForm className="mb-6" fields={fields} pending={add.isPending} error={add.error}
        onSubmit={(v, done) => { add.mutate({ name: v.name, category_id: v.category || undefined, aliases: [v.name.toLowerCase()] }, { onSuccess: done }); }} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={paging.text} onChange={paging.setText} placeholder="Search vendor name or alias" />
        <Select aria-label="Category" value={paging.filter.category_id ?? paging.filter.category ?? ""}
          onChange={(e) => {
            const v = e.target.value;
            paging.setFilter(v === "none" || v === "set" ? { category: v } : v ? { category_id: v } : {});
          }}>
          <option value="">All categories</option>
          <option value="none">No category</option>
          {(cats.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </div>
      <VendorsTable vendors={items} total={total} categories={cats.data ?? []} loading={vendors.isLoading} sort={paging.sort} onSort={paging.toggleSort}
        emptyText={filtered ? "No vendors match" : undefined} />
      <Pager page={paging.page} pages={pages} total={total} limit={paging.size} onPage={paging.setPage} onLimit={paging.setSize} />
    </>
  );
}
