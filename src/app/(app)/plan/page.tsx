"use client";

import { useState } from "react";
import { useBudget } from "@/components/budget";
import { PeriodBar } from "@/components/period-bar";
import { DebtForm } from "@/components/plan/debt-form";
import { ImportDialog, MoveDialog, PeriodPicker } from "@/components/plan/dialogs";
import { ExpenseForm } from "@/components/plan/expense-form";
import { IncomeForm } from "@/components/plan/income-form";
import { Subscriptions } from "@/components/plan/subscriptions";
import { useDnd } from "@/components/ui/dnd";
import { CatIcon, Ui, iconFor } from "@/components/ui/icons";
import { Chip, Menu, MoneyCell } from "@/components/ui/kit";
import { money } from "@/lib/format";
import { debtStatus, periodInfo, periodTotals, plural, type Row } from "@/lib/logic";
import { daysLeft, parseIso, periodLabel, periodOf, samePeriodLastMonth } from "@/lib/period";
import type { Category, Group, Income } from "@/lib/types";

type Dialog =
  | { kind: "picker" }
  | { kind: "import" }
  | { kind: "expense"; cat?: Category; groupId?: string }
  | { kind: "move"; ids: string[] }
  | { kind: "income"; income?: Income }
  | { kind: "debt"; categoryId?: string };

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
const MONTHS = ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"];
const shortDay = (iso: string) => { const d = parseIso(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };

export default function PlanPage() {
  const b = useBudget();
  const { period, today, categories, groupsSorted, catsOf, setPlan, setPaid, removeFromPeriod, startPeriod, updateIncome,
    deleteIncome, hideGroups, reorderGroups, reorderCategories, updateCategory, showToast, addStarter, debts } = b;
  const t = periodTotals(b, period);

  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [renaming, setRenaming] = useState<string | null>(null);
  const [selPeriod, setSelPeriod] = useState(period);
  if (selPeriod !== period) { setSelPeriod(period); setSelected(new Set()); }

  // Порядок: усі витрати (і приховані в цьому періоді), щоб перетягування не збивало порядок деінде.
  const order = {
    groups: groupsSorted.map((g) => g.id),
    items: groupsSorted.flatMap((g) => catsOf(g.id).map((c) => ({ id: c.id, group_id: g.id }))),
  };
  const dnd = useDnd(order, (next, drag) => {
    if (drag.kind === "group") reorderGroups(next.groups).catch(() => {});
    else reorderCategories(next.items).catch(() => {});
  });

  const hasAny = categories.some((c) => !c.archived);
  if (!hasAny) {
    return (
      <main className="wrap">
        <PeriodBar />
        <section className="card pad" style={{ alignItems: "flex-start" }}>
          <h2>Почнімо з витрат</h2>
          <p className="lb" style={{ margin: 0, lineHeight: 1.5 }}>Додайте стартовий набір (оренда, зв&apos;язок, продукти, борги, накопичення…) або створіть першу витрату самі. Усе можна змінити пізніше.</p>
          <div className="row">
            <button type="button" className="btn pri" onClick={() => addStarter().catch(() => {})}>Додати стартовий набір</button>
            <button type="button" className="btn" onClick={() => setDialog({ kind: "expense" })}><Ui k="plus" />Створити витрату</button>
          </div>
        </section>
        {dialog?.kind === "expense" ? <ExpenseForm period={period} onClose={() => setDialog(null)} /> : null}
      </main>
    );
  }

  const info = periodInfo(b, period);
  if (!info.started) {
    const src = samePeriodLastMonth(period);
    const srcInc = b.incomes.filter((i) => i.period === src && i.kind === "period");
    return (
      <main className="wrap">
        <PeriodBar />
        <section className="card pad" style={{ alignItems: "flex-start", padding: 28, gap: 16 }} aria-labelledby="empty-title">
          <h2 id="empty-title" style={{ fontSize: 20 }}>Період ще не заповнений</h2>
          <p className="lb" style={{ margin: 0, fontSize: 15, lineHeight: 1.6, maxWidth: 680 }}>
            Тут поки порожньо. Перенесіть план з іншого періоду або почніть з нуля: з&apos;являться витрати, які додаються в кожен новий період,
            платежі за боргами{srcInc.length ? ` і ${srcInc.map((i) => i.name.toLowerCase()).join(", ")} з ${periodLabel(src)} (очікувано ${money(srcInc.reduce((x, i) => x + (i.received ?? i.expected ?? 0), 0))})` : ""}.
          </p>
          {t.rows.length ? <p className="lb" style={{ margin: 0 }}>Сюди вже перенесено: {t.rows.map((r) => r.cat.name).join(", ")}.</p> : null}
          <div className="row">
            <button type="button" className="btn pri" onClick={() => setDialog({ kind: "import" })}><Ui k="copy" />Перенести план з {periodLabel(src)}</button>
            <button type="button" className="btn" onClick={() => { startPeriod(period).catch(() => {}); }}><Ui k="plus" />Почати з нуля</button>
          </div>
        </section>
        <div style={{ maxWidth: 420 }}><Subscriptions /></div>
        {dialog?.kind === "import" ? <ImportDialog onClose={() => setDialog(null)} /> : null}
      </main>
    );
  }

  const rows = t.rows;
  const visibleIds = rows.map((r) => r.cat.id);
  const selIds = [...selected].filter((id) => visibleIds.includes(id));
  // Порожню категорію можна прибрати з «Плану» цього періоду; з'явиться знову, щойно в ній буде витрата.
  const hiddenNow = periodInfo(b, period).hidden_categories;
  const isEmpty = (g: Group) => !rows.some((r) => r.group.id === g.id);
  const shownGroups = groupsSorted.filter((g) => !(isEmpty(g) && hiddenNow.includes(g.id)));
  const hiddenGroups = groupsSorted.filter((g) => isEmpty(g) && hiddenNow.includes(g.id));
  const selGroups = shownGroups.filter((g) => isEmpty(g) && selected.has(g.id)).map((g) => g.id);
  const selCount = selIds.length + selGroups.length;
  const selPlan = rows.filter((r) => selIds.includes(r.cat.id)).reduce((s, r) => s + r.plan, 0);
  const toggleSel = (ids: string[], on: boolean) => setSelected((prev) => {
    const n = new Set(prev);
    ids.forEach((id) => (on ? n.add(id) : n.delete(id)));
    return n;
  });
  const left = daysLeft(period, today);
  const groupSum = (g: Group) => rows.filter((r) => r.group.id === g.id).reduce((s, r) => s + r.plan, 0);
  const barBase = Math.max(t.base, t.planned, 1);
  const quick = [...rows.filter((r) => r.group.tag === "savings"), ...rows.filter((r) => r.group.tag === "debt")].slice(0, 3);

  async function addFree(r: Row) {
    const before = r.plan;
    try {
      await setPlan(period, r.cat.id, { amount: before + t.free });
      showToast(`${money(t.free)} додано в «${r.cat.name}»`, { label: "Скасувати", run: () => { setPlan(period, r.cat.id, { amount: before }).catch(() => {}); } });
    } catch {}
  }

  function rename(cat: Category, name: string) {
    setRenaming(null);
    const n = name.trim();
    if (n && n !== cat.name) updateCategory(cat.id, { name: n }).then(() => showToast(`Перейменовано на «${n}»`)).catch(() => {});
  }

  const debtSub = (r: Row) => {
    const debt = debts.find((d) => d.category_id === r.cat.id);
    if (!debt) return null;
    const st = debtStatus(b, debt, today);
    const k = st.dates.findIndex((x) => periodOf(x) === period);
    return k >= 0
      ? `платіж ${k + 1} з ${debt.payments} · лишилось ${money(st.remaining)}`
      : `борг ${money(debt.total)} · лишилось ${money(st.remaining)}${st.next ? ` · наступний ${shortDay(st.next)}` : ""}`;
  };

  return (
    <main className="wrap">
      <PeriodBar right={
        <button type="button" className="btn" aria-haspopup="dialog" onClick={() => setDialog({ kind: "import" })}>
          <Ui k="copy" />Перенести план<Ui k="chevron" />
        </button>
      } />

      <section className="tiles" aria-label="Підсумок періоду">
        <div className="card tile">
          <span className="k">Бюджет</span>
          <span className="v">{money(t.received)}</span>
          <span className="h">отримано{t.pending > 0 ? ` · очікується ${money(t.pending)}` : ""}</span>
        </div>
        <div className="card tile">
          <span className="k">Заплановано</span>
          <span className="v">{money(t.planned)}</span>
          <span className="h">{t.base > 0 ? `${pct(t.planned, t.base)}% ${t.byExpected ? "очікуваного доходу" : "доходу"}` : "дохід ще не вписано"}</span>
        </div>
        <div className={`card tile ${t.free < 0 ? "over" : "free"}`}>
          <span className="k">{t.free < 0 ? "План більший за дохід" : "Ще не розподілено"}
            {t.byExpected ? <Chip color={t.free < 0 ? "#FFB4A8" : "#8FD9B6"} bg={t.free < 0 ? "#3A2222" : "#1F3A2E"}>за очікуваним доходом</Chip> : null}</span>
          <span className="v">{money(Math.abs(t.free))}</span>
          <span className="h">{t.free < 0 ? "зменште план якоїсь витрати" : t.base > 0 ? `${pct(t.free, t.base)}% доходу вільні` : "додайте дохід періоду"}</span>
        </div>
        <div className="card tile">
          <span className="k">Витрачено</span>
          <span className="v">{money(t.spent)}</span>
          <span className="h">сума фактів · {pct(t.spent, t.planned)}% від плану</span>
        </div>
      </section>

      <section className="card" aria-labelledby="inc-title" style={{ position: "relative", padding: "12px 20px" }}>
        <details>
          <summary className="row" style={{ minHeight: 44, paddingRight: 170 }}>
            <span className="chev"><Ui k="chevron" /></span>
            <h2 id="inc-title">Доходи періоду</h2>
            <span className="lb">{t.incomes.length} {plural(t.incomes.length, "дохід", "доходи", "доходів")} · очікується {money(t.expected)} · отримано {money(t.received)}</span>
          </summary>
          <div style={{ paddingTop: 8 }}>
            {t.incomes.length ? (
              <div className="scroll-x">
                <table className="t" style={{ minWidth: 560 }}>
                  <thead><tr><th className="l" style={{ width: "38%" }}>Дохід</th><th className="l" style={{ width: "18%" }}>Дата</th><th style={{ width: "18%" }}>Очікувано, ₴</th><th style={{ width: "18%" }}>Отримано, ₴</th><th style={{ width: "8%" }}><span className="sr">Дії</span></th></tr></thead>
                  <tbody>
                    {t.incomes.map((i) => (
                      <tr key={i.id}>
                        <th scope="row"><span className="name"><span className="inc-ico"><Ui k="up" size={18} /></span>
                          <span>{i.name}<small>{i.kind === "period" ? `підставляється в новий період` : "додатковий дохід"}</small></span></span></th>
                        <td className="l">{shortDay(i.date)}</td>
                        <td><MoneyCell label={`Очікувано: ${i.name}`} value={i.expected} nullable placeholder="—"
                          onSave={(v) => { updateIncome(i.id, { expected: v }).catch(() => {}); }} /></td>
                        <td><MoneyCell label={`Отримано: ${i.name}`} value={i.received} nullable placeholder="—"
                          onSave={(v) => { updateIncome(i.id, { received: v }).catch(() => {}); }} /></td>
                        <td className="c"><Menu label={`Дії: ${i.name}`} items={[
                          { label: "Змінити", icon: "pen", run: () => setDialog({ kind: "income", income: i }) },
                          "sep",
                          { label: "Видалити", icon: "trash", danger: true, run: () => { deleteIncome(i.id).catch(() => {}); } },
                        ]} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="empty" style={{ padding: "8px 0" }}>Доходів у цьому періоді ще немає. Додайте зарплату, аванс чи інший дохід.</p>}
            <p className="lb" style={{ margin: "10px 0 4px" }}>Кожен запис потрапляє в «Операції».</p>
          </div>
        </details>
        <button type="button" className="btn" style={{ position: "absolute", top: 12, right: 20, height: 40 }} onClick={() => setDialog({ kind: "income" })}>
          <Ui k="plus" />Додати дохід
        </button>
      </section>

      <section className="card pad" aria-label="Розподіл доходу">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2>Куди йде дохід</h2>
          <span className="lb">{money(t.planned)} з {money(t.base)}</span>
        </div>
        <div className="dist" role="img" aria-label={groupsSorted.map((g) => `${g.name} ${money(groupSum(g))}`).join(", ") + (t.free > 0 ? `, не розподілено ${money(t.free)}` : "")}>
          {groupsSorted.map((g) => groupSum(g) > 0 ? <div key={g.id} style={{ width: `${(groupSum(g) / barBase) * 100}%`, background: g.color }} /> : null)}
          {t.free > 0 ? <div className="rest" /> : null}
        </div>
        <div className="legend">
          {groupsSorted.map((g) => <span key={g.id}><i style={{ background: g.color }} />{g.name} {money(groupSum(g))}</span>)}
        </div>
        {t.free > 0 && quick.length ? (
          <div className="quick">
            <span style={{ fontSize: 14, color: "#C9CBD1", marginRight: 4 }}>Вільні <b className="ok-t">{money(t.free)}</b> — куди відкласти?</span>
            {quick.map((r) => (
              <button key={r.cat.id} type="button" className="btn" onClick={() => addFree(r)}
                style={{ height: 40, borderColor: `${r.group.color}55`, background: `${r.group.color}1A`, color: r.group.color }}>
                + {r.cat.name}
              </button>
            ))}
          </div>
        ) : null}
      </section>

      <div className="plan-grid">
        <div className="plan-head">
          <div className="toolbar">
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <h2>План на період</h2>
              <span className="lb">{rows.length} {plural(rows.length, "витрата", "витрати", "витрат")} · тягніть за <Ui k="grip" size={12} /> щоб змінити порядок</span>
            </div>
            <div className="row" style={{ marginLeft: "auto" }}>
              <button type="button" className="btn" style={{ padding: "0 12px" }} aria-label={`Витрати періоду: вибрано ${rows.length}`} title="Витрати періоду"
                onClick={() => setDialog({ kind: "picker" })}>
                <Ui k="filter" size={18} /><span className="badge">{rows.length}</span>
              </button>
              <button type="button" className="btn pri" onClick={() => setDialog({ kind: "expense" })}><Ui k="plus" stroke={2.4} />Створити витрату</button>
            </div>
          </div>
          {selCount ? (
            <div className="bulk" role="region" aria-label="Дії з вибраними витратами">
              <span className="what"><b>Вибрано {selCount}</b><span>{selIds.length ? ` · план ${money(selPlan)}` : selGroups.length === 1 ? " порожня категорія" : " порожні категорії"}</span></span>
              <div className="acts">
                {selIds.length ? (
                  <>
                    <button type="button" className="bb" title="Перенести в інший період" onClick={() => setDialog({ kind: "move", ids: selIds })}><Ui k="arrow" />Перенести</button>
                    <button type="button" className="bb" onClick={() => { setPaid(period, selIds, true).then(() => { setSelected(new Set()); showToast(`Позначено оплаченими: ${selIds.length}`); }).catch(() => {}); }}>
                      <Ui k="check" />Позначити оплаченими
                    </button>
                  </>
                ) : null}
                <button type="button" className="bb sq" aria-label="Прибрати з періоду" title="Прибрати з періоду" style={{ color: "var(--bad)" }}
                  onClick={() => {
                    (async () => {
                      if (selIds.length) await removeFromPeriod(period, selIds);
                      if (selGroups.length) await hideGroups(period, selGroups, true);
                      setSelected(new Set());
                    })().catch(() => {});
                  }}><Ui k="trash" /></button>
              </div>
              <button type="button" className="bb sq ghost" aria-label="Скасувати вибір" title="Скасувати вибір" onClick={() => setSelected(new Set())}><Ui k="close" size={18} /></button>
            </div>
          ) : null}
        </div>

        <div className="plan-main">
          {shownGroups.map((g) => {
            const gr = rows.filter((r) => r.group.id === g.id);
            const ids = gr.length ? gr.map((r) => r.cat.id) : [g.id];
            const allSel = ids.every((id) => selected.has(id));
            const paidN = gr.filter((r) => r.paid).length;
            return (
              <section key={g.id} className={`grp ${dnd.cls("group", g.id)}`} data-group={g.id} aria-label={g.name}>
                <div className="grp-head">
                  {dnd.grip("group", g.id, `категорія ${g.name}`)}
                  <input type="checkbox" className="sel" aria-label={gr.length ? `Вибрати всі в категорії ${g.name}` : `Вибрати порожню категорію ${g.name}`} checked={allSel}
                    onChange={(e) => toggleSel(ids, e.target.checked)} style={{ marginRight: 4 }} />
                  <span className="dot" style={{ background: g.color }} />
                  <h3>{g.name}</h3>
                  <span className="lb">{gr.length} {plural(gr.length, "витрата", "витрати", "витрат")} · {paidN} оплачено</span>
                  <span className="spacer" />
                  {g.tag === "debt" ? (
                    <button type="button" className="btn small" style={{ color: g.color, borderColor: "#4A2C2C" }} onClick={() => setDialog({ kind: "debt" })}>
                      <Ui k="plus" size={14} />Новий борг
                    </button>
                  ) : null}
                  <button type="button" className="ib" aria-label={`Додати витрату в категорію ${g.name}`} onClick={() => setDialog({ kind: "expense", groupId: g.id })}>
                    <Ui k="plus" size={18} />
                  </button>
                </div>
                {gr.length ? (
                  <div className="scroll-x">
                    <table className="t">
                      <thead><tr>
                        <th style={{ width: "9%" }}><span className="sr">Порядок і вибір</span></th>
                        <th className="l" style={{ width: "35%" }}>Витрата</th>
                        <th style={{ width: "18%" }}>План, ₴</th>
                        <th style={{ width: "18%" }}>Факт, ₴</th>
                        <th style={{ width: "12%", textAlign: "center" }}>Оплачено</th>
                        <th style={{ width: "8%" }}><span className="sr">Дії</span></th>
                      </tr></thead>
                      <tbody>
                        {gr.map((r) => {
                          const on = selected.has(r.cat.id);
                          const sub = g.tag === "debt" ? debtSub(r) : r.auto ? "з підписок цього періоду" : null;
                          return (
                            <tr key={r.cat.id} data-item={r.cat.id} className={[on ? "on" : "", r.plan ? "" : "noplan", dnd.cls("item", r.cat.id)].join(" ")}>
                              <td className="c-sel" style={{ textAlign: "left", padding: "8px 4px" }}>
                                <span className="cellflex">{dnd.grip("item", r.cat.id, r.cat.name)}
                                  <input type="checkbox" className="sel" aria-label={`Вибрати ${r.cat.name}`} checked={on} onChange={(e) => toggleSel([r.cat.id], e.target.checked)} /></span>
                              </td>
                              <th scope="row">
                                <span className="name">
                                  <CatIcon k={iconFor(r.cat)} color={g.color} />
                                  <span>
                                    {renaming === r.cat.id ? (
                                      <input className="input" style={{ height: 36 }} defaultValue={r.cat.name} autoFocus aria-label={`Нова назва для ${r.cat.name}`} maxLength={60}
                                        onBlur={(e) => rename(r.cat, e.target.value)}
                                        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setRenaming(null); }} />
                                    ) : r.cat.name}
                                    {sub ? <small>{sub}</small> : null}
                                  </span>
                                </span>
                              </th>
                              <td className="c-plan"><MoneyCell label={`План: ${r.cat.name}`} value={r.plan}
                                onSave={(v) => { setPlan(period, r.cat.id, { amount: v ?? 0 }).catch(() => {}); }} /></td>
                              <td className="c-fact"><MoneyCell label={`Факт: ${r.cat.name}`} value={r.hasFact ? r.fact : null} nullable placeholder="—"
                                onSave={(v) => { setPlan(period, r.cat.id, { fact: v }).catch(() => {}); }} /></td>
                              <td className="c-paid" style={{ textAlign: "center" }}>
                                <input type="checkbox" className="ck" aria-label={`${r.cat.name} оплачено`} checked={r.paid}
                                  onChange={(e) => { setPaid(period, [r.cat.id], e.target.checked).catch(() => {}); }} />
                              </td>
                              <td className="c-more" style={{ textAlign: "center" }}>
                                <Menu label={`Дії: ${r.cat.name}`} items={[
                                  { label: "Редагувати", icon: "pen", run: () => setDialog({ kind: "expense", cat: r.cat }) },
                                  { label: "Перейменувати", icon: "rename", run: () => setRenaming(r.cat.id) },
                                  { label: "Перенести в інший період", icon: "arrow", run: () => setDialog({ kind: "move", ids: [r.cat.id] }) },
                                  ...(g.tag === "debt" ? [{ label: debts.some((d) => d.category_id === r.cat.id) ? "Борг: сума й графік" : "Налаштувати як борг", icon: "card" as const, run: () => setDialog({ kind: "debt", categoryId: r.cat.id }) }] : []),
                                  "sep",
                                  { label: "Прибрати з періоду", icon: "trash", danger: true, run: () => { removeFromPeriod(period, [r.cat.id]).catch(() => {}); } },
                                ]} />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot><tr>
                        <td />
                        <th scope="row">Разом</th>
                        <td className="num">{money(gr.reduce((s, r) => s + r.plan, 0))}</td>
                        <td className="num">{money(gr.reduce((s, r) => s + r.fact, 0))}</td>
                        <td /><td />
                      </tr></tfoot>
                    </table>
                  </div>
                ) : (
                  <p className="empty" style={{ padding: "14px 16px 16px", borderTop: "1px solid var(--line)" }}>
                    У цьому періоді витрат тут немає. Додайте кнопкою «+» або перетягніть сюди.
                  </p>
                )}
              </section>
            );
          })}
          {hiddenGroups.length ? (
            <div className="row lb" style={{ padding: "0 4px" }}>
              <span>Приховано в цьому періоді: {hiddenGroups.map((g) => g.name).join(", ")}</span>
              <button type="button" className="btn small" onClick={() => { hideGroups(period, hiddenGroups.map((g) => g.id), false).catch(() => {}); }}>Показати</button>
            </div>
          ) : null}
        </div>

        <aside className="plan-aside">
          <Subscriptions />
          <section className="card pad" style={{ gap: 10 }}>
            <h2>Вільно на день</h2>
            <span style={{ fontSize: 26, fontWeight: 700 }} className="num">{left > 0 && t.free > 0 ? money(t.free / left) : money(0)}</span>
            <p className="lb" style={{ margin: 0, lineHeight: 1.5 }}>
              {left > 0 ? `Якщо більше нічого не планувати: ${money(Math.max(0, t.free))} ÷ ${left} ${plural(left, "день", "дні", "днів")}.` : "Період уже закінчився."}
            </p>
          </section>
        </aside>
      </div>

      {dialog?.kind === "picker" ? <PeriodPicker onClose={() => setDialog(null)} onCreate={() => setDialog({ kind: "expense" })} /> : null}
      {dialog?.kind === "import" ? <ImportDialog onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "expense" ? (
        <ExpenseForm cat={dialog.cat} groupId={dialog.groupId} period={period} onClose={() => setDialog(null)}
          onMove={(id) => setDialog({ kind: "move", ids: [id] })} />
      ) : null}
      {dialog?.kind === "move" ? <MoveDialog ids={dialog.ids} onClose={() => setDialog(null)} onDone={() => { setDialog(null); setSelected(new Set()); }} /> : null}
      {dialog?.kind === "income" ? <IncomeForm income={dialog.income} period={period} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "debt" ? <DebtForm categoryId={dialog.categoryId} onClose={() => setDialog(null)} /> : null}
    </main>
  );
}
