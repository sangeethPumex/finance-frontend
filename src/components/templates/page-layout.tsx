"use client";

import type { Icon } from "@phosphor-icons/react";
import { InlineError, PageHeader } from "../molecules";
import { FindingsPanel } from "../organisms/findings-panel";

/** Standard page: header, request error, what the app noticed about this page, then content. */
export function PageLayout({ title, icon, description, action, error, compact, children }: { title: string; icon?: Icon; description?: string; action?: React.ReactNode; error?: unknown; compact?: boolean; children: React.ReactNode }) {
  return (
    <>
      <PageHeader title={title} icon={icon} description={description} action={action} compact={compact} />
      <div className="mb-4 empty:hidden"><InlineError error={error} /></div>
      <FindingsPanel />
      {children}
    </>
  );
}
