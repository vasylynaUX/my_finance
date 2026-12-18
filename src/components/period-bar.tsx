"use client";

import { useBudget } from "@/components/budget";
import { daysLeft, monthLabel, monthOf, periodLabel, periodOf, periodSource, shiftPeriod, todayIso } from "@/lib/period";

export function PeriodBar({ mode = "period", onMode }: { mode?: "period" | "month"; onMode?: (m: "period" | "month") => void }) {
  const { period, setPeriod } = useBudget();
  const current = periodOf(todayIso());
  const left = daysLeft(period);
  const step = mode === "month" ? 2 : 1;
  return (
    <div className="pbar">
      <div>
        <h1>{mode === "month" ? monthLabel(monthOf(period)) : periodLabel(period)}</h1>
        <div className="src">
          {mode === "month"
            ? "обидва періоди місяця"
            : `${periodSource(period)}${period === current ? ` · лишилось днів: ${left}` : ""}`}
        </div>
      </div>
      <div className="arrows">
        {onMode ? (
          <div className="seg" role="group" aria-label="Масштаб">
            <button aria-pressed={mode === "period"} onClick={() => onMode("period")}>Період</button>
            <button aria-pressed={mode === "month"} onClick={() => onMode("month")}>Місяць</button>
          </div>
        ) : null}
        <button className="icon" aria-label="Попередній" onClick={() => setPeriod(shiftPeriod(period, -step))}>‹</button>
        {period !== current ? (
          <button className="btn ghost small" onClick={() => setPeriod(current)}>Сьогодні</button>
        ) : null}
        <button className="icon" aria-label="Наступний" onClick={() => setPeriod(shiftPeriod(period, step))}>›</button>
      </div>
    </div>
  );
}
