"use client";

import { useBudget, useTotals } from "@/components/budget";
import { MoneyInput } from "@/components/money-input";
import { PeriodBar } from "@/components/period-bar";
import { StarterCategories } from "@/components/starter";
import { money } from "@/lib/format";
import { periodLabel, samePeriodLastMonth } from "@/lib/period";
import { GROUPS } from "@/lib/types";

export default function PlanPage() {
  const { period, periods, plans, activeCategories, setPlan, copyPlans, setExpectedIncome, showToast } = useBudget();
  const t = useTotals([period]);

  if (!activeCategories.length) return <StarterCategories />;

  const expected = periods.find((p) => p.key === period)?.expected_income ?? 0;
  const prev = samePeriodLastMonth(period);
  const prevHas = plans.some((p) => p.period === prev && p.amount > 0);
  const thisHas = plans.some((p) => p.period === period && p.amount > 0);
  const free = t.income - t.planned;

  return (
    <>
      <PeriodBar />

      <div className="toolbar">
        <div style={{ maxWidth: 280 }}>
          <label className="label" htmlFor="income">Очікуваний дохід за період, ₴</label>
          <MoneyInput id="income" label="Очікуваний дохід" value={expected}
            onSave={(n) => setExpectedIncome(period, n).catch(() => {})} />
        </div>
        {prevHas ? (
          <button className="btn ghost" onClick={async () => {
            try {
              const n = await copyPlans(prev, period);
              showToast(`Скопійовано ${n} рядків плану з ${periodLabel(prev)}`);
            } catch {}
          }}>
            {thisHas ? "Підставити" : "Скопіювати"} план з {periodLabel(prev)}
          </button>
        ) : null}
      </div>

      {t.income > 0 ? (
        free < 0
          ? <div className="warn">План більший за дохід на <b>{money(-free)}</b>. Зменште якусь категорію, щоб не піти в мінус.</div>
          : free > 0
            ? <div className="good">Ще не розподілено <b>{money(free)}</b>. Можна відкласти в накопичення або на борг.</div>
            : <div className="good">Кожна гривня має своє призначення.</div>
      ) : <p className="note">Вкажіть очікуваний дохід, щоб бачити, скільки ще не розподілено.</p>}

      <section className="section">
        <h2>План на період <small>заплановано {money(t.planned)} з {money(t.income)}</small></h2>
        <div className="scroll">
          <table className="table">
            <thead>
              <tr><th>Категорія</th><th className="r">План, ₴</th><th className="r">Факт</th><th className="r">Залишок</th><th className="r">Оплачено</th></tr>
            </thead>
            <tbody>
              {GROUPS.map((g) => {
                const rows = t.rows.filter((r) => r.cat.grp === g.id);
                if (!rows.length) return null;
                const gp = rows.reduce((s, r) => s + r.plan, 0);
                return [
                  <tr className="gh" key={g.id}>
                    <td colSpan={5}>
                      <span className="dot" style={{ background: `var(--g-${g.id})`, display: "inline-block", marginRight: 8 }} />
                      {g.label} · {money(gp)}
                    </td>
                  </tr>,
                  ...rows.map((r) => {
                    const rest = r.plan - r.fact;
                    return (
                      <tr key={r.cat.id}>
                        <td>{r.cat.name}{r.cat.archived ? <span className="note"> (в архіві)</span> : null}</td>
                        <td className="r">
                          <MoneyInput id={`plan-${r.cat.id}`} label={`План: ${r.cat.name}`} value={r.plan}
                            onSave={(n) => setPlan(period, r.cat.id, { amount: n }).catch(() => {})} />
                        </td>
                        <td className="r">{money(r.fact)}</td>
                        <td className={`r ${rest < 0 ? "st-over" : ""}`}>{money(rest)}</td>
                        <td className="r">
                          <input type="checkbox" className="check" aria-label={`Оплачено: ${r.cat.name}`} checked={r.paid}
                            onChange={(e) => setPlan(period, r.cat.id, { paid: e.target.checked }).catch(() => {})} />
                        </td>
                      </tr>
                    );
                  }),
                ];
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
