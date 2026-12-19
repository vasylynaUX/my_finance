"use client";

import { useState } from "react";
import { useBudget } from "@/components/budget";
import { PeriodSettings } from "@/components/plan/period-settings";
import { Ui } from "@/components/ui/icons";
import { plural } from "@/lib/logic";
import { daysLeft, kindName, periodDays, periodLabel, periodOf, ruleOf, shiftPeriod } from "@/lib/period";

/** Назва періоду й перемикач. Період спільний для всіх сторінок. */
export function PeriodBar({ right }: { right?: React.ReactNode }) {
  const { period, setPeriod, today, incomes } = useBudget();
  const [settings, setSettings] = useState(false);
  const current = periodOf(today);
  const total = periodDays(period);
  const left = daysLeft(period, today);
  const names = incomes.filter((i) => i.period === period && i.kind === "period").map((i) => i.name);
  const source = names.length ? names.join(" + ") : kindName(ruleOf(period));
  let sub: React.ReactNode;
  if (period === current) sub = <>{source} · лишилось <b>{left} {plural(left, "день", "дні", "днів")}</b> з {total}</>;
  else if (period < current) sub = `${source} · минулий період`;
  else sub = `${source} · наступний період`;
  return (
    <div className="pbar pbar-per">
      <button type="button" className="round" aria-label="Попередній період" onClick={() => setPeriod(shiftPeriod(period, -1))}><Ui k="left" size={18} /></button>
      <div className="pbar-t">
        <h1>{periodLabel(period)}</h1>
        <p>{sub}</p>
      </div>
      <button type="button" className="round" aria-label="Наступний період" onClick={() => setPeriod(shiftPeriod(period, 1))}><Ui k="right" size={18} /></button>
      <button type="button" className="round" aria-label="Налаштувати періоди" title="Налаштувати періоди" aria-haspopup="dialog" onClick={() => setSettings(true)}><Ui k="sliders" size={18} /></button>
      {period !== current ? <button type="button" className="btn small pbar-now" onClick={() => setPeriod(current)}>До поточного</button> : null}
      {right ? <div className="pbar-end">{right}</div> : null}
      {settings ? <PeriodSettings onClose={() => setSettings(false)} /> : null}
    </div>
  );
}
