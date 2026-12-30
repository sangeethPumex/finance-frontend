import { api, type Category } from "@/lib/api";
import { lineBody, type Household, type Line, type Plan, type PlanDetail, type PlanRow } from "@/lib/budget-plan";

/** The server answers 404 "not found" for a household or plan that does not exist yet; here that is an ordinary empty answer. */
async function orNull<T>(p: Promise<T>): Promise<T | null> {
  try { return await p; } catch (e) { if (e instanceof Error && e.message === "not found") return null; throw e; }
}

export const getHousehold = () => orNull(api<Household>("/budget/household"));
export const saveHousehold = (h: { name: string; default_split: string; default_split_a_bp: number; members: { slot: "a" | "b"; name: string; linked_user_id: number | null; income_paise: number }[] }) =>
  api<Household>("/budget/household", { method: "PUT", body: h });
export const listPeople = () => api<{ id: number; name: string }[]>("/budget/people");
/** The planner owner's categories: a partner it is shared with has their own, which its lines cannot use. */
export const listCategories = () => api<Category[]>("/budget/categories");
export const listPlans = () => api<PlanRow[]>("/budget/plans");
export const getPlan = (month: string) => orNull(api<PlanDetail>(`/budget/plans/${month}`));
export const createPlan = (month: string) => api<PlanDetail>("/budget/plans", { method: "POST", body: { month } });
export const autofillPlan = (month: string) => api<PlanDetail & { added: number }>(`/budget/plans/${month}/autofill`, { method: "POST" });
export const patchPlan = (month: string, p: Pick<Plan, "income_a_paise" | "income_b_paise" | "buffer_paise" | "note">) => api<PlanDetail>(`/budget/plans/${month}`, { method: "PATCH", body: p });
export const deletePlan = (month: string) => api<void>(`/budget/plans/${month}`, { method: "DELETE" });
export const addLine = (month: string, body: ReturnType<typeof lineBody>) => api<Line>(`/budget/plans/${month}/lines`, { method: "POST", body });
export const putLine = (l: Line) => api<Line>(`/budget/lines/${l.id}`, { method: "PUT", body: lineBody(l) });
export const deleteLine = (id: string) => api<void>(`/budget/lines/${id}`, { method: "DELETE" });
