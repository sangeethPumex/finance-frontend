import { dehydrate, hydrate, type DehydratedState, type QueryClient } from "@tanstack/react-query";

// The last API replies are kept in localStorage, so a page opens with them at once and then refetches.
// This is financial data on the device: forgetSaved() runs on sign-out and whenever the login page opens.
const DATA = "catalyst.cache", SESSION = "catalyst.cache.session";
export const MAX_AGE = 24 * 60 * 60_000;
const MAX_QUERIES = 60;
/** The profile form copies its data into inputs, where an old copy could be saved over a newer one. */
const NEVER = ["profile"];
// A new build drops what the old one saved, as the shapes may differ.
const BUILD = process.env.NEXT_PUBLIC_BUILD_ID ?? "";

type Saved = { build: string; session: string; queries: DehydratedState["queries"] };

const keep = (q: DehydratedState["queries"][number]) =>
  !NEVER.includes(String(q.queryKey[0])) && q.state.dataUpdatedAt > Date.now() - MAX_AGE;

/** Removes the saved replies. The new session id stops tabs opened earlier from writing theirs back. */
export function forgetSaved() {
  try {
    localStorage.removeItem(DATA);
    localStorage.setItem(SESSION, `${Date.now()}.${Math.random()}`);
  } catch { /* storage blocked: nothing was saved */ }
}

/** Puts the saved replies into client, then keeps saving its replies. Returns the cleanup. */
export function persistQueries(client: QueryClient): () => void {
  let session = "";
  const current = () => localStorage.getItem(SESSION) ?? "";
  try {
    session = current();
    const saved = JSON.parse(localStorage.getItem(DATA) ?? "null") as Saved | null;
    if (saved && saved.build === BUILD && saved.session === session) hydrate(client, { queries: saved.queries.filter(keep) });
  } catch { /* storage blocked or unreadable: start empty */ }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const save = () => {
    clearTimeout(timer);
    timer = undefined;
    try {
      if (current() !== session) return; // signed out since this tab started
      const queries = dehydrate(client, { shouldDehydrateMutation: () => false }).queries
        .filter(keep).sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt).slice(0, MAX_QUERIES);
      localStorage.setItem(DATA, JSON.stringify({ build: BUILD, session, queries } satisfies Saved));
    } catch {
      try { localStorage.removeItem(DATA); } catch { /* storage blocked */ } // full: nothing is better than an old copy
    }
  };
  const unsubscribe = client.getQueryCache().subscribe(() => { timer ??= setTimeout(save, 1000); });
  window.addEventListener("pagehide", save);
  return () => {
    clearTimeout(timer);
    unsubscribe();
    window.removeEventListener("pagehide", save);
  };
}
