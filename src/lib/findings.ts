import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

/** Something the backend noticed by itself. body is written by code from recorded figures; ai_note is the model's reading of it. */
export type Finding = {
  id: string; kind: string; type: "issue" | "prediction" | "recommendation" | "question";
  pages: string[]; title: string; body: string; tone: "good" | "warn" | "bad" | "info"; href?: string;
  stake_paise: number; ai_note?: string; outcome?: string;
  action: { kind?: "link_payee" | "create_mandate"; name?: string; vendor_id?: string; category_id?: string };
};
export type Findings = { items: Finding[]; checked: Finding[]; brief: string };

export const FINDING_KEYS = ["findings"];
/** Refetched now and then: the backend looks again after new payments arrive. */
export const useFindings = (enabled = true) => useQuery({ queryKey: FINDING_KEYS, queryFn: () => api<Findings>("/findings"), enabled, refetchInterval: 2 * 60_000, staleTime: 30_000 });
