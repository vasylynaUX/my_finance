"use client";

import { useState } from "react";
import { useBudget } from "@/components/budget";
import { IncomeForm } from "@/components/plan/income-form";
import { Ui } from "@/components/ui/icons";
import { money } from "@/lib/format";
import { sum } from "@/lib/logic";
import { parseIso, periodLabel, periodOf } from "@/lib/period";
import type { Income } from "@/lib/types";

const MONTHS = ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"];
const day = (iso: string) => { const d = parseIso(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };

/** Журнал доходів за всі періоди. Нові доходи додаються лише на «Плані». */
export default function OperationsPage() {
  const { incomes, deleteIncome, today, setPeriod } = useBudget();
  const [q, setQ] = useState("");
  const [p, setP] = useState("");
  const [kind, setKind] = useState<"all" | "period" | "extra">("all");
  const [edit, setEdit] = useState<Income | null>(null);
  const current = periodOf(today);

  const periods = [...new Set(incomes.map((i) => i.period))].sort().reverse();
  const query = q.trim().toLowerCase();
  const list = incomes.filter((i) => (!p || i.period === p) && (kind === "all" || i.kind === kind) && (!query || i.name.toLowerCase().includes(query)));
  const byPeriod = [...new Set(list.map((i) => i.period))].sort().reverse();

  return (
    <main className="wrap mid">
      <div className="page-title">
        <h1>Операції</h1>
        <p>Журнал доходів за всі періоди. Нові доходи додаються на «Плані»; зміна чи видалення тут оновлює «План» того ж періоду й «Огляд».</p>
      </div>

      <div className="row" style={{ gap: 12 }}>
        <label className="search" style={{ flex: "1 1 240px" }}><Ui k="search" />
          <input aria-label="Пошук за назвою" placeholder="Знайти за назвою" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <label className="search" style={{ flex: "0 1 260px" }}><Ui k="cal" />
          <select aria-label="Період" value={p} onChange={(e) => setP(e.target.value)}>
            <option value="">Усі періоди</option>
            {periods.map((x) => <option key={x} value={x}>{periodLabel(x)}</option>)}
          </select>
        </label>
        <div className="seg" role="group" aria-label="Тип доходу">
          {([["all", "Усі"], ["period", "Дохід періоду"], ["extra", "Додаткові"]] as const).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>
          ))}
        </div>
      </div>

      <div className="tiles">
        <div className="card tile"><span className="k">Записів</span><span className="v">{list.length}</span></div>
        <div className="card tile"><span className="k">Очікувано за вибраний час</span><span className="v">{money(sum(list.map((i) => i.expected ?? 0)))}</span></div>
        <div className="card tile free"><span className="k">Отримано за вибраний час</span><span className="v">{money(sum(list.map((i) => i.received ?? 0)))}</span></div>
      </div>

      {!list.length ? (
        <div className="card pad"><p className="empty">{incomes.length ? "За цим фільтром записів немає." : "Доходів ще немає. Додайте зарплату, аванс чи інший дохід на «Плані»."}</p></div>
      ) : byPeriod.map((per) => {
        const rows = list.filter((i) => i.period === per).sort((a, b) => b.date.localeCompare(a.date) || b.sort - a.sort);
        return (
          <section key={per} className="card" aria-label={periodLabel(per)}>
            <div className="row" style={{ padding: "14px 20px", borderBottom: "1px solid var(--line)" }}>
              <h2 style={{ fontSize: 16 }}>{periodLabel(per)}</h2>
              {per === current ? <span className="chip" style={{ color: "var(--acc-txt)", background: "var(--acc-bg)" }}>поточний період</span> : null}
              <span className="spacer" />
              <span className="lb">очікувано <b className="num" style={{ color: "var(--ink)" }}>{money(sum(rows.map((i) => i.expected ?? 0)))}</b> · отримано <b className="num ok-t">{money(sum(rows.map((i) => i.received ?? 0)))}</b></span>
              <button type="button" className="btn small" onClick={() => setPeriod(per)} title="Зробити цей період вибраним на «Плані» й «Огляді»">Вибрати період</button>
            </div>
            <div className="scroll-x">
              <table className="t stack ops-t" style={{ minWidth: 640 }}>
                <thead><tr>
                  <th className="l" style={{ width: "16%" }}>Дата</th><th className="l" style={{ width: "28%" }}>Дохід</th><th className="l" style={{ width: "16%" }}>Тип</th>
                  <th style={{ width: "15%" }}>Очікувано</th><th style={{ width: "15%" }}>Отримано</th><th style={{ width: "10%", textAlign: "center" }}>Дії</th>
                </tr></thead>
                <tbody>
                  {rows.map((i) => (
                    <tr key={i.id}>
                      <td className="l c-date">{day(i.date)}</td>
                      <th scope="row" className="c-name">{i.name}</th>
                      <td className="l c-type"><span className="chip" style={i.kind === "period" ? { color: "#8FD9B6", background: "#16241D" } : { color: "var(--acc-txt)", background: "var(--acc-bg)" }}>{i.kind === "period" ? "дохід періоду" : "додатковий"}</span></td>
                      <td className="c-exp">{i.expected != null ? money(i.expected) : "—"}</td>
                      <td className={"c-got" + (i.received != null ? " ok-t" : "")}>{i.received != null ? money(i.received) : "—"}</td>
                      <td className="c-act" style={{ textAlign: "center", whiteSpace: "nowrap" }}>
                        <button type="button" className="ib small" aria-label={`Змінити: ${i.name}, ${day(i.date)}`} onClick={() => setEdit(i)}><Ui k="pen" /></button>
                        <button type="button" className="ib small danger" aria-label={`Видалити: ${i.name}, ${day(i.date)}`} onClick={() => { deleteIncome(i.id).catch(() => {}); }}><Ui k="trash" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}

      {edit ? <IncomeForm income={edit} period={edit.period} onClose={() => setEdit(null)} /> : null}
    </main>
  );
}
