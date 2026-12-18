"use client";

import Link from "next/link";
import { useState } from "react";
import { useBudget, useTotals } from "@/components/budget";
import { PeriodBar } from "@/components/period-bar";
import { QuickAdd } from "@/components/quick-add";
import { StarterCategories } from "@/components/starter";
import { money, STATUS_LABEL, status } from "@/lib/format";
import { daysLeft, monthOf, periodsOfMonth } from "@/lib/period";
import { GROUPS } from "@/lib/types";

export default function Overview() {
  const { period, activeCategories } = useBudget();
  const [mode, setMode] = useState<"period" | "month">("period");
  const periods = mode === "month" ? periodsOfMonth(monthOf(period)) : [period];
  const t = useTotals(periods);

  if (!activeCategories.length) return <StarterCategories />;

  const canSpend = t.income - t.spent;
  const unallocated = t.income - t.planned;
  const left = daysLeft(period);
  const perDay = left > 0 && canSpend > 0 ? canSpend / left : 0;
  const usedPct = t.income > 0 ? Math.min(100, (t.spent / t.income) * 100) : 0;

  return (
    <>
      <PeriodBar mode={mode} onMode={setMode} />

      <section className="hero" aria-label="Підсумки">
        <div className="big">
          <div>
            <div className="k">Можна витратити ще</div>
            <div className={`v${canSpend < 0 ? " neg" : ""}`}>{money(canSpend)}</div>
            {mode === "period" && perDay > 0 ? <div className="sub" style={{ marginTop: 10 }}>≈ {money(perDay)} на день до кінця періоду</div> : null}
          </div>
          <div>
            <div className="meter" aria-hidden><span style={{ width: `${usedPct}%` }} /></div>
            <div className="sub" style={{ marginTop: 8 }}>
              {t.income > 0
                ? `Витрачено ${Math.round((t.spent / t.income) * 100)}% доходу`
                : "Вкажіть очікуваний дохід на сторінці «План»"}
            </div>
          </div>
        </div>
        <div className="figs">
          <div className="fig">
            <div className="k">Дохід</div>
            <div className="v">{money(t.income)}</div>
            <div className="h">{t.incomeFact > 0 ? "отримано" : t.incomeExpected > 0 ? "очікується" : "ще не вказано"}</div>
          </div>
          <div className="fig">
            <div className="k">Витрачено</div>
            <div className="v">{money(t.spent)}</div>
            <div className="h">{t.expenses.length} операцій</div>
          </div>
          <div className="fig">
            <div className="k">Заплановано</div>
            <div className="v">{money(t.planned)}</div>
            <div className="h"><Link href="/plan" style={{ color: "inherit" }}>Змінити план</Link></div>
          </div>
          <div className="fig">
            <div className="k">Не розподілено</div>
            <div className={`v${unallocated < 0 ? " neg" : ""}`}>{money(unallocated)}</div>
            <div className="h">{unallocated < 0 ? "план більший за дохід" : "дохід мінус план"}</div>
          </div>
        </div>
      </section>

      <QuickAdd />

      <section className="section">
        <h2>Куди йдуть гроші <small>план і факт за категоріями</small></h2>
        <div className="groups">
          {GROUPS.map((g) => {
            const rows = t.rows.filter((r) => r.cat.grp === g.id && (r.plan > 0 || r.fact > 0 || !r.cat.archived));
            if (!rows.length) return null;
            const gp = rows.reduce((s, r) => s + r.plan, 0);
            const gf = rows.reduce((s, r) => s + r.fact, 0);
            return (
              <div className="group" key={g.id}>
                <header>
                  <span className="dot" style={{ background: `var(--g-${g.id})` }} />
                  <b>{g.label}</b>
                  <span className="sum">{money(gf)} з {money(gp)}</span>
                </header>
                {rows.map((r) => {
                  const st = status(r.plan, r.fact);
                  const pct = r.plan > 0 ? Math.min(100, (r.fact / r.plan) * 100) : r.fact > 0 ? 100 : 0;
                  const rest = r.plan - r.fact;
                  return (
                    <div className="row" key={r.cat.id}>
                      <div className="top-line">
                        <span className="name">{r.cat.name}</span>
                        <span className="nums"><b>{money(r.fact)}</b> / {money(r.plan)}</span>
                      </div>
                      <div className="bar" role="img" aria-label={`${STATUS_LABEL[st]}: ${Math.round(pct)}%`}>
                        <span className={`bg-${st}`} style={{ width: `${pct}%` }} />
                      </div>
                      <div className={`left st-${st}`}>
                        {st === "none" ? "Без плану" : rest === 0 ? "Використано повністю" : rest > 0 ? `Лишилось ${money(rest)}` : `Перевищено на ${money(-rest)}`}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
        {t.uncategorized > 0 ? <p className="note">Без категорії: {money(t.uncategorized)}</p> : null}
      </section>
    </>
  );
}
