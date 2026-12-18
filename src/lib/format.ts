const nf = new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 0 });

export const money = (n: number) => `${nf.format(Math.round(n))} ₴`;
export const num = (n: number) => nf.format(Math.round(n));

export type Status = "ok" | "near" | "over" | "none";

/** До 80% — у нормі, 80–100% — майже ліміт, понад 100% — перевищено. */
export function status(plan: number, fact: number): Status {
  if (plan <= 0) return fact > 0 ? "over" : "none";
  const r = fact / plan;
  if (r > 1) return "over";
  if (r >= 0.8) return "near";
  return "ok";
}

export const STATUS_LABEL: Record<Status, string> = {
  ok: "У нормі",
  near: "Майже ліміт",
  over: "Перевищено",
  none: "Без плану",
};
