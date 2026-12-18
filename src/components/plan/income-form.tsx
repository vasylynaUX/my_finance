"use client";

import { useState } from "react";
import { useBudget } from "@/components/budget";
import { ConfirmDelete, Modal } from "@/components/ui/kit";
import { num } from "@/lib/format";
import { parseMoney } from "@/lib/logic";
import { periodLabel, periodOf, periodRange } from "@/lib/period";
import type { Income } from "@/lib/types";

/** Дохід: той самий запис видно на «Плані» й в «Операціях». */
export function IncomeForm({ income, period, onClose }: { income?: Income; period: string; onClose: () => void }) {
  const { addIncome, updateIncome, deleteIncome, showToast, today } = useBudget();
  const { start, end } = periodRange(period);
  const [name, setName] = useState(income?.name ?? "");
  const [expected, setExpected] = useState(income?.expected != null ? num(income.expected) : "");
  const [received, setReceived] = useState(income?.received != null ? num(income.received) : "");
  const [date, setDate] = useState(income?.date ?? (today >= start && today <= end ? today : start));
  const [carry, setCarry] = useState(income ? income.kind === "period" : false);
  const [busy, setBusy] = useState(false);

  const exp = parseMoney(expected);
  const got = parseMoney(received);
  const valid = name.trim() && date && (exp != null || got != null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    const row = { name: name.trim(), date, expected: exp, received: got, kind: carry ? "period" as const : "extra" as const };
    try {
      if (income) await updateIncome(income.id, row); else await addIncome(row);
      const moved = periodOf(date) !== period;
      showToast(moved ? `Збережено в період ${periodLabel(periodOf(date))}` : income ? `Збережено: ${row.name}` : `Додано дохід «${row.name}»`);
      onClose();
    } catch { setBusy(false); }
  }

  return (
    <Modal title={income ? "Дохід" : "Новий дохід"} sub="Той самий запис видно в «Операціях»" onClose={onClose}
      footer={
        <>
          {income ? <ConfirmDelete question="Видалити дохід?" busy={busy}
            onYes={async () => { setBusy(true); try { await deleteIncome(income.id); onClose(); } catch { setBusy(false); } }} /> : null}
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>Скасувати</button>
          <button type="submit" form="income-form" className="btn pri" disabled={busy || !valid}>Зберегти</button>
        </>
      }>
      <form id="income-form" onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="field">
          <label className="lb" htmlFor="if-name">Назва</label>
          <input id="if-name" className="input" value={name} maxLength={60} autoFocus={!income}
            placeholder="Наприклад, Підробіток" onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="two">
          <div className="field">
            <label className="lb" htmlFor="if-exp">Очікувано, ₴</label>
            <input id="if-exp" className="input right" inputMode="decimal" style={{ fontWeight: 700 }} placeholder="0"
              value={expected} onChange={(e) => setExpected(e.target.value)} />
          </div>
          <div className="field">
            <label className="lb" htmlFor="if-got">Отримано, ₴</label>
            <input id="if-got" className="input right" inputMode="decimal" placeholder="ще не надійшло"
              value={received} onChange={(e) => setReceived(e.target.value)} />
          </div>
        </div>
        <div className="two">
          <div className="field">
            <label className="lb" htmlFor="if-date">Дата</label>
            <input id="if-date" className="input" type="date" value={date} required onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="field">
            <span className="lb">Період</span>
            <div className="input ro" aria-live="polite">{date ? periodLabel(periodOf(date)) : "—"}</div>
          </div>
        </div>
        <label className="toggle">
          <input type="checkbox" className="sel" checked={carry} onChange={(e) => setCarry(e.target.checked)} />
          <span>Підставляти цю суму в новий період</span><span className="lb">зарплата, аванс</span>
        </label>
        <p className="lb" style={{ margin: 0, lineHeight: 1.5 }}>Бюджет періоду рахується з «Отримано». Поки його немає, «Не розподілено» рахується від «Очікувано».</p>
      </form>
    </Modal>
  );
}
