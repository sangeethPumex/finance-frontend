"use client";

import { useEffect, useState } from "react";
import { IconContext } from "@phosphor-icons/react";
import { QueryClient, QueryClientProvider, useIsFetching, useIsMutating } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { DialogProvider } from "./organisms/dialogs";
import { MAX_AGE, persistQueries } from "@/lib/query-cache";

/** Thin indeterminate bar at the top while any request is in flight;. */
function TopLoader() {
  const busy = useIsFetching() + useIsMutating() > 0;
  if (!busy) return null;
  return (
    <div role="status" aria-label="Loading" className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-0.5 overflow-hidden bg-ink/10">
      <div className="top-loader h-full w-1/3 bg-ink" />
    </div>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, gcTime: MAX_AGE, retry: 1, refetchOnWindowFocus: false } } }));
  // After mount, so server and client render the same first frame.
  useEffect(() => persistQueries(client), [client]);
  return (
    <IconContext.Provider value={{ weight: "light" }}>
      <QueryClientProvider client={client}><TopLoader /><DialogProvider>{children}</DialogProvider></QueryClientProvider>
      <Toaster position="top-right" richColors closeButton toastOptions={{ style: { borderRadius: 2 } }} />
    </IconContext.Provider>
  );
}
