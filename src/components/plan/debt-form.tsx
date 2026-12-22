"use client";

import { useState } from "react";
import { useBudget } from "@/components/budget";
import { Chip, ConfirmDelete, Modal } from "@/components/ui/kit";
import { money, num } from "@/lib/format";
import { debtStatus, parseMoney } from "@/lib/logic";
import { isoDate, parseIso, periodLabel, periodOf } from "@/lib/period";

const MONTHS = ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"];
export const dayLabel = (iso: string) => { const d = parseIso(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };

/** Найближча дата з цим числом місяця, не раніше за сьогодні. */
function nextDay(today: string, day: number) {
  const t = parseIso(today);
  for (let i = 0; i < 2; i++) {
    const last = new Date(t.getFullYear(), t.getMonth() + i + 1, 0).getDate();
    const d = new Date(t.getFullYear(), t.getMonth() + i, Math.min(day, last));
    if (isoDate(d) >= today) return isoDate(d);
  }
  return today;
}

/** Нова оплата частинами або налаштування наявного: загальна сума й графік платежів. */
export function DebtForm({ categoryId, onClose, onExpense }: {
  categoryId?: string;
  onClose: () => void;
  /** Перейти до звичайної витрати: для боргу без графіка платежів. */
  onExpense?: () => void;
}) {
  const b = useBudget();
  const { categories, debts, debtGroup, saveDebt, deleteDebt, showToast, today } = b;
  const cat = categoryId ? categories.find((c) => c.id === categoryId) : undefined;
  const debt = categoryId ? debts.find((d) => d.category_id === categoryId) : undefined;

  const [name, setName] = useState(cat?.name ?? "");
  const [total, setTotal] = useState(debt ? num(debt.total) : "");
  const [count, setCount] = useState(debt ? String(debt.payments) : "");
  const [day, setDay] = useState(debt ? String(debt.pay_day) : "");
  const [pay, setPay] = useState(debt ? num(debt.payment) : "");
  const [first, setFirst] = useState(debt?.first_date ?? "");
  const [busy, setBusy] = useState(false);

  const payments = Math.min(600, Math.max(0, Math.floor(Number(count) || 0)));
  const payDay = Math.min(31, Math.max(0, Math.floor(Number(day) || 0)));
  const firstDate = first || (payDay ? nextDay(today, payDay) : "");
  const draft = {
    id: debt?.id ?? "draft", category_id: categoryId ?? "draft", total: parseMoney(total) ?? 0, payments,
    pay_day: payDay || (firstDate ? parseIso(firstDate).getDate() : 1), payment: parseMoney(pay) ?? 0, first_date: firstDate,
  };
  const st = debtStatus(b, draft, today);
  const valid = !!name.trim() && draft.total > 0 && payments > 0 && !!firstDate && draft.payment > 0;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    try {
      await saveDebt(categoryId ?? null, { name: name.trim(), icon: cat?.icon ?? "", total: draft.total, payments, pay_day: draft.pay_day, payment: draft.payment, first_date: firstDate });
      showToast(`«${name.trim()}» збережено: ${payments} ${payments === 1 ? "платіж" : "платежів"} у «Плані»`);
      onClose();
    } catch { setBusy(false); }
  }

  return (
    <Modal title={debt ? "Борг" : cat ? "Налаштувати борг" : "Оплата частинами"} sub="Загальна сума і графік платежів" onClose={onClose} width={600}
      footer={
        <>
          {debt ? <ConfirmDelete label="Видалити борг" question="Видалити борг і майбутні платежі?" busy={busy}
            onYes={async () => { setBusy(true); try { await deleteDebt(categoryId!); onClose(); } catch { setBusy(false); } }} /> : null}
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>Скасувати</button>
          <button type="submit" form="debt-form" className="btn pri" disabled={busy || !valid}>Зберегти</button>
        </>
      }>
      <form id="debt-form" onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {!cat && onExpense ? (
          <p className="lb debt-hint">Позичили без графіка? <button type="button" onClick={onExpense}>Додайте як звичайну витрату</button></p>
        ) : null}
        <div className="field">
          <label className="lb" htmlFor="df-name">{debt || cat ? "Назва боргу" : "Назва"}</label>
          <input id="df-name" className="input" value={name} maxLength={60} autoFocus={!cat}
            placeholder="Наприклад, розстрочка на ноутбук" onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="two">
          <div className="field">
            <label className="lb" htmlFor="df-total">Загальна сума боргу, ₴</label>
            <input id="df-total" className="input right" inputMode="decimal" style={{ fontWeight: 700 }} placeholder="0"
              value={total} onChange={(e) => setTotal(e.target.value)} />
          </div>
          <div className="field">
            <span className="lb">Категорія</span>
            <div className="input ro"><span className="dot" style={{ background: debtGroup?.color, width: 8, height: 8 }} />{debtGroup?.name ?? "Борги"}</div>
          </div>
        </div>
        <div className="three">
          <div className="field">
            <label className="lb" htmlFor="df-n">Кількість платежів</label>
            <input id="df-n" className="input right" inputMode="numeric" placeholder="0" value={count} onChange={(e) => setCount(e.target.value)} />
          </div>
          <div className="field">
            <label className="lb" htmlFor="df-day">Число місяця</label>
            <input id="df-day" className="input right" inputMode="numeric" placeholder="напр. 15" value={day} onChange={(e) => setDay(e.target.value)} />
          </div>
          <div className="field">
            <label className="lb" htmlFor="df-pay">Сума платежу, ₴</label>
            <input id="df-pay" className="input right" inputMode="decimal" placeholder="0" value={pay} onChange={(e) => setPay(e.target.value)} />
          </div>
        </div>
        <div className="field">
          <label className="lb" htmlFor="df-first">Перший платіж</label>
          <input id="df-first" className="input" type="date" value={firstDate} onChange={(e) => setFirst(e.target.value)} />
        </div>
        <div style={{ borderRadius: 14, background: "var(--surf2)", padding: "14px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="row" style={{ justifyContent: "space-between" }}><b style={{ fontSize: 14 }}>Графік платежів</b><span className="lb">кожен платіж стає рядком у «Плані» свого періоду</span></div>
          {st.dates.length ? (
            <>
              <div className="segbar">{st.dates.slice(0, 60).map((x) => <span key={x} className={st.paidDates.has(x) ? "on" : ""} />)}</div>
              <div className="row lb" style={{ justifyContent: "space-between" }}>
                <span>Сплачено <b style={{ color: "var(--ink)" }}>{money(st.paid)}</b> · {st.done} з {payments} платежів</span>
                <span>Лишилось <b style={{ color: "var(--ink)" }}>{money(st.remaining)}</b></span>
              </div>
              <ul className="sched" aria-label="Платежі">
                {st.dates.map((x, i) => {
                  const done = st.paidDates.has(x);
                  const next = x === st.next;
                  return (
                    <li key={x}>
                      <span className="lb" style={{ width: 28 }}>{i + 1}</span>
                      <span style={{ flex: 1 }}>{dayLabel(x)} <span className="lb">· {periodLabel(periodOf(x))}</span></span>
                      {done ? <Chip color="var(--ok)" bg="#16241D">сплачено</Chip> : next ? <Chip color="var(--acc-txt)" bg="var(--acc-bg)">наступний</Chip> : null}
                      <b className="num">{money(draft.payment)}</b>
                    </li>
                  );
                })}
              </ul>
              {draft.payment * payments !== draft.total && draft.total > 0 && draft.payment > 0 ? (
                <p className="lb" style={{ margin: 0 }}>Платежів разом {money(draft.payment * payments)}, загальна сума {money(draft.total)}.</p>
              ) : null}
            </>
          ) : <p className="lb" style={{ margin: 0 }}>Вкажіть кількість платежів, число місяця й суму платежу.</p>}
        </div>
        <p className="lb" style={{ margin: 0, lineHeight: 1.5 }}>Платежі з датою до {debt?.created_at ? dayLabel(debt.created_at.slice(0, 10)) : "сьогодні"} вважаються сплаченими. Далі сплачено = факти платежів на «Плані». Залишок = загальна сума мінус сплачено, але не менше нуля.</p>
      </form>
    </Modal>
  );
}
