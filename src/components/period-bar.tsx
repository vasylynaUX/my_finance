"use client";

import { useBudget } from "@/components/budget";
import { Ui } from "@/components/ui/icons";
import { plural } from "@/lib/logic";
import { daysLeft, periodLabel, periodOf, periodRange, periodSource, shiftPeriod, parseIso } from "@/lib/period";

/** Назва періоду й перемикач. Період спільний для всіх сторінок. */
export function PeriodBar({ right }: { right?: React.ReactNode }) {
  const { period, setPeriod, today } = useBudget();
  const current = periodOf(today);
  const { start, end } = periodRange(period);
  const total = Math.round((parseIso(end).getTime() - parseIso(start).getTime()) / 86400000) + 1;
  const left = daysLeft(period, today);
  let sub: React.ReactNode = periodSource(period);
  if (period === current) sub = <>{periodSource(period)} · лишилось <b>{left} {plural(left, "день", "дні", "днів")}</b> з {total}</>;
  else if (period < current) sub = `${periodSource(period)} · минулий період`;
  else sub = `${periodSource(period)} · наступний період`;
  return (
    <div className="pbar pbar-per">
      <button type="button" className="round" aria-label="Попередній період" onClick={() => setPeriod(shiftPeriod(period, -1))}><Ui k="left" size={18} /></button>
      <div className="pbar-t">
        <h1>{periodLabel(period)}</h1>
        <p>{sub}</p>
      </div>
      <button type="button" className="round" aria-label="Наступний період" onClick={() => setPeriod(shiftPeriod(period, 1))}><Ui k="right" size={18} /></button>
      {period !== current ? <button type="button" className="btn small pbar-now" onClick={() => setPeriod(current)}>До поточного</button> : null}
      {right ? <div className="pbar-end">{right}</div> : null}
    </div>
  );
}
