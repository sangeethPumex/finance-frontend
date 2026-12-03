// Form fields to API payload for the wedding planner. No imports, so planner-form.test.mjs can run it with plain node.
export type Option = { value: string; label: string };
export type Field = {
  /** Payload key; "a.b" nests. */
  name: string;
  label: string;
  /** money: rupees typed, paise sent. date: a day, sent as IST midnight. tags: comma separated. multi: checkboxes. */
  type?: "text" | "money" | "number" | "date" | "time" | "textarea" | "select" | "checkbox" | "multi" | "tags" | "tel" | "email" | "url";
  options?: Option[];
  required?: boolean;
  /** select only: the empty choice is sent as null. */
  nullable?: boolean;
  placeholder?: string;
  hint?: string;
  wide?: boolean;
};

/** The IST calendar day (YYYY-MM-DD) of an instant; "" when there is none. */
export const toDay = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : "");
export const fromDay = (day: string) => (day ? new Date(`${day}T00:00:00+05:30`).toISOString() : null);

/** Typed rupees to paise; blank is 0; null when it is not a non-negative amount. */
export function paise(text: string): number | null {
  const v = text.replace(/[₹,\s]/g, "");
  if (v === "") return 0;
  return /^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(v) ? Math.round(Number(v) * 100) : null;
}

export const get = (o: unknown, path: string): unknown => path.split(".").reduce<unknown>((v, k) => (v as Record<string, unknown> | undefined)?.[k], o);

/** The text a field starts with. */
export function initialText(f: Field, v: unknown): string {
  if (f.type === "money") return typeof v === "number" && v ? String(v / 100) : "";
  if (f.type === "date") return toDay(v as string | null | undefined);
  if (f.type === "tags") return Array.isArray(v) ? v.join(", ") : "";
  return v === undefined || v === null ? "" : String(v);
}

export function readFields(fields: Field[], form: FormData): { values: Record<string, unknown>; error?: string } {
  const values: Record<string, unknown> = {};
  for (const f of fields) {
    const text = String(form.get(f.name) ?? "").trim();
    let v: unknown = text;
    if (f.required && f.type !== "multi" && f.type !== "checkbox" && !text) return { values, error: `${f.label} is required` };
    if (f.type === "money") {
      v = paise(text);
      if (v === null) return { values, error: `${f.label}: enter a valid amount` };
    } else if (f.type === "number") {
      v = Number(text || 0);
      if (!Number.isInteger(v) || (v as number) < 0) return { values, error: `${f.label}: enter a whole number` };
    } else if (f.type === "checkbox") v = form.has(f.name);
    else if (f.type === "multi") v = form.getAll(f.name).map(String);
    else if (f.type === "tags") v = text.split(",").map((t) => t.trim()).filter(Boolean);
    else if (f.type === "date") v = fromDay(text);
    else if (f.nullable && !text) v = null;
    const keys = f.name.split("."), last = keys.pop()!;
    let at = values;
    for (const k of keys) at = (at[k] ??= {}) as Record<string, unknown>;
    at[last] = v;
  }
  return { values };
}
