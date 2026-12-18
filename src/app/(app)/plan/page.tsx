"use client";

import { useEffect, useRef, useState } from "react";
import { useBudget, useTotals } from "@/components/budget";
import { MoneyInput } from "@/components/money-input";
import { PeriodBar } from "@/components/period-bar";
import { CategoryPicker } from "@/components/plan/category-picker";
import { ExpenseForm } from "@/components/plan/expense-form";
import { CatIcon, Ui, iconFor } from "@/components/plan/icons";
import { MoveDialog } from "@/components/plan/move-dialog";
import { Subscriptions } from "@/components/plan/subscriptions";
import { StarterCategories } from "@/components/starter";
import { money } from "@/lib/format";
import { daysLeft, periodLabel, samePeriodLastMonth } from "@/lib/period";
import { GROUPS, type Category, type Group } from "@/lib/types";

type Dialog =
  | { kind: "picker" }
  | { kind: "create"; group?: Group }
  | { kind: "edit"; cat: Category }
  | { kind: "move"; ids: string[] };

type Drop = { kind: "cat"; id: string; before: boolean } | { kind: "group"; id: Group; before: boolean } | null;
type Drag = { kind: "cat" | "group"; id: string } | null;

const plural = (n: number, one: string, few: string, many: string) =>
  n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many;

export default function PlanPage() {
  const b = useBudget();
  const {
    period, periods, plans, categories, activeCategories, groupOrder, setPlan, setPaid, copyPlans,
    setExpectedIncome, showToast, removeFromPeriod, reorderCategories, setGroupOrder, updateCategory, planTools,
  } = b;
  const t = useTotals([period]);

  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag>(null);
  const [drop, setDrop] = useState<Drop>(null);
  const dropRef = useRef<Drop>(null);

  // Вибір скидається при зміні періоду.
  const [selPeriod, setSelPeriod] = useState(period);
  if (selPeriod !== period) { setSelPeriod(period); setSelected(new Set()); }

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e instanceof PointerEvent && (e.target as HTMLElement).closest?.(".pl-menu-wrap")) return;
      setMenu(null);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [menu]);

  if (!activeCategories.length) return <StarterCategories />;

  const expected = periods.find((p) => p.key === period)?.expected_income ?? 0;
  const prev = samePeriodLastMonth(period);
  const prevHas = plans.some((p) => p.period === prev && p.amount > 0);
  const thisHas = plans.some((p) => p.period === period && p.amount > 0);
  const free = t.income - t.planned;
  const left = daysLeft(period);
  const pct = (n: number) => (t.income > 0 ? Math.round((n / t.income) * 100) : 0);
  const rows = t.rows;
  const visibleIds = rows.map((r) => r.cat.id);
  const byGroup = (g: Group) => rows.filter((r) => r.cat.grp === g);
  const groupSum = (g: Group) => byGroup(g).reduce((s, r) => s + r.plan, 0);
  const barBase = Math.max(t.income, t.planned, 1);
  const quick = rows.filter((r) => r.cat.grp === "savings" || r.cat.grp === "debt").slice(0, 3);
  const selIds = [...selected].filter((id) => visibleIds.includes(id));
  const selPlan = selIds.reduce((s, id) => s + (rows.find((r) => r.cat.id === id)?.plan ?? 0), 0);

  const toggleSel = (ids: string[], on: boolean) => setSelected((prevSel) => {
    const n = new Set(prevSel);
    for (const id of ids) { if (on) n.add(id); else n.delete(id); }
    return n;
  });

  async function addFree(catId: string, name: string) {
    const cur = rows.find((r) => r.cat.id === catId)?.plan ?? 0;
    try {
      await setPlan(period, catId, { amount: cur + free });
      showToast(`${money(free)} додано в «${name}»`, { label: "Скасувати", run: () => { setPlan(period, catId, { amount: cur }).catch(() => {}); } });
    } catch {}
  }

  async function removeIds(ids: string[]) {
    try {
      const undo = await removeFromPeriod(period, ids);
      setSelected(new Set());
      showToast(`Прибрано з періоду: ${ids.length} ${plural(ids.length, "витрата", "витрати", "витрат")}`, { label: "Повернути", run: () => { undo().catch(() => {}); } });
    } catch {}
  }

  // ——— Перетягування: мишею, пальцем або стрілками з клавіатури ———
  const fullOrder = () => [...categories].sort((a, c) => a.sort - c.sort);

  function applyCatDrop(id: string, target: Drop) {
    if (!target) return;
    const list = fullOrder().filter((c) => c.id !== id);
    const moving = categories.find((c) => c.id === id);
    if (!moving) return;
    let grp: Group = moving.grp;
    let at = list.length;
    if (target.kind === "cat") {
      if (target.id === id) return;
      const i = list.findIndex((c) => c.id === target.id);
      grp = list[i].grp;
      at = target.before ? i : i + 1;
    } else {
      grp = target.id;
      const last = list.map((c) => c.grp).lastIndexOf(grp);
      at = last >= 0 ? last + 1 : list.length;
    }
    list.splice(at, 0, { ...moving, grp });
    reorderCategories(list.map((c) => ({ id: c.id, grp: c.grp }))).catch(() => {});
  }

  function applyGroupDrop(id: Group, target: Drop) {
    if (!target || target.kind !== "group" || target.id === id) return;
    const order = groupOrder.filter((g) => g !== id);
    const i = order.indexOf(target.id);
    order.splice(target.before ? i : i + 1, 0, id);
    setGroupOrder(order).catch(() => {});
  }

  function startDrag(e: React.PointerEvent, kind: "cat" | "group", id: string) {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    setDrag({ kind, id });
    setMenu(null);
    const move = (ev: PointerEvent) => {
      if (ev.clientY < 70) window.scrollBy(0, -14);
      else if (ev.clientY > window.innerHeight - 70) window.scrollBy(0, 14);
      const under = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
      let next: Drop = null;
      if (kind === "cat") {
        const row = under?.closest<HTMLElement>("[data-cat]");
        const grp = under?.closest<HTMLElement>("[data-group]");
        if (row) {
          const r = row.getBoundingClientRect();
          next = { kind: "cat", id: row.dataset.cat!, before: ev.clientY < r.top + r.height / 2 };
        } else if (grp) next = { kind: "group", id: grp.dataset.group as Group, before: false };
      } else {
        const grp = under?.closest<HTMLElement>("[data-group]");
        if (grp) {
          const r = grp.getBoundingClientRect();
          next = { kind: "group", id: grp.dataset.group as Group, before: ev.clientY < r.top + r.height / 2 };
        }
      }
      dropRef.current = next;
      setDrop(next);
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      const target = dropRef.current;
      if (kind === "cat") applyCatDrop(id, target); else applyGroupDrop(id as Group, target);
      dropRef.current = null;
      setDrag(null);
      setDrop(null);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  }

  function keyMove(e: React.KeyboardEvent, kind: "cat" | "group", id: string) {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const up = e.key === "ArrowUp";
    if (kind === "group") {
      const i = groupOrder.indexOf(id as Group);
      const j = up ? i - 1 : i + 1;
      if (j < 0 || j >= groupOrder.length) return;
      applyGroupDrop(id as Group, { kind: "group", id: groupOrder[j], before: up });
      return;
    }
    const ordered = groupOrder.flatMap((g) => byGroup(g).map((r) => r.cat.id));
    const i = ordered.indexOf(id);
    const j = up ? i - 1 : i + 1;
    if (j < 0 || j >= ordered.length) return;
    applyCatDrop(id, { kind: "cat", id: ordered[j], before: up });
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-grip="${id}"]`)?.focus());
  }

  const grip = (kind: "cat" | "group", id: string, label: string) => (
    <button type="button" className="pl-grip" data-grip={id} aria-label={`Перетягнути: ${label}. Стрілки вгору й вниз змінюють порядок`}
      onPointerDown={(e) => startDrag(e, kind, id)} onKeyDown={(e) => keyMove(e, kind, id)}>
      <Ui k="grip" />
    </button>
  );

  return (
    <>
      <div className="pl-head">
        <PeriodBar />
        {prevHas ? (
          <button className="pl-btn" onClick={async () => {
            try { const n = await copyPlans(prev, period); showToast(`Скопійовано ${n} рядків плану з ${periodLabel(prev)}`); } catch {}
          }}>
            <Ui k="copy" />{thisHas ? "Підставити" : "Скопіювати"} план з {periodLabel(prev)}
          </button>
        ) : null}
      </div>

      {!planTools ? (
        <div className="warn">
          Частина нових можливостей (іконки, категорії періоду, перенесення, порядок груп, підписки) запрацює після оновлення бази:
          застосуйте в Supabase файл <code>supabase/migrations/20261219000000_plan_tools.sql</code>.
        </div>
      ) : null}

      <section className="pl-tiles" aria-label="Підсумок періоду">
        <div className="pl-tile">
          <label className="pl-k" htmlFor="income">Очікуваний дохід, ₴</label>
          <MoneyInput id="income" label="Очікуваний дохід" value={expected} onSave={(n) => setExpectedIncome(period, n).catch(() => {})} />
        </div>
        <div className="pl-tile">
          <span className="pl-k">Заплановано</span>
          <span className="pl-v">{money(t.planned)}</span>
          <span className="pl-h">{t.income > 0 ? `${pct(t.planned)}% доходу` : "дохід не вказано"}</span>
        </div>
        <div className={`pl-tile ${free < 0 ? "bad" : "free"}`}>
          <span className="pl-k">{free < 0 ? "План більший за дохід" : "Ще не розподілено"}</span>
          <span className="pl-v">{money(Math.abs(free))}</span>
          <span className="pl-h">{free < 0 ? "зменште якусь категорію" : t.income > 0 ? `${pct(free)}% доходу вільні` : "вкажіть дохід"}</span>
        </div>
        <div className="pl-tile">
          <span className="pl-k">Витрачено</span>
          <span className="pl-v">{money(t.spent)}</span>
          <span className="pl-h">{t.planned > 0 ? `${Math.round((t.spent / t.planned) * 100)}% від плану` : "плану ще немає"}</span>
        </div>
      </section>

      <section className="pl-card" aria-labelledby="dist-title">
        <div className="pl-card-head">
          <h2 id="dist-title" style={{ flex: 1 }}>Куди йде дохід</h2>
          <span className="note">{money(t.planned)} з {money(t.income)}</span>
        </div>
        <div className="pl-dist" role="img"
          aria-label={groupOrder.map((g) => `${GROUPS.find((x) => x.id === g)?.label} ${money(groupSum(g))}`).join(", ") + (free > 0 ? `, не розподілено ${money(free)}` : "")}>
          {groupOrder.map((g) => groupSum(g) > 0
            ? <span key={g} style={{ width: `${(groupSum(g) / barBase) * 100}%`, background: `var(--g-${g})` }} />
            : null)}
          {free > 0 ? <span className="rest" style={{ flex: 1 }} /> : null}
        </div>
        <div className="pl-legend">
          {groupOrder.map((g) => (
            <span key={g}><i style={{ background: `var(--g-${g})` }} />{GROUPS.find((x) => x.id === g)?.label} {money(groupSum(g))}</span>
          ))}
        </div>
        {free > 0 && quick.length ? (
          <div className="pl-quick">
            <span>Вільні <b className="st-ok">{money(free)}</b> — куди відкласти?</span>
            {quick.map((r) => (
              <button key={r.cat.id} type="button" className={`pl-btn small ${r.cat.grp}`} onClick={() => addFree(r.cat.id, r.cat.name)}>
                + {r.cat.name}
              </button>
            ))}
          </div>
        ) : null}
      </section>

      <div className="pl-layout">
        <div className="pl-main">
          <div className="pl-toolbar">
            <h2>План на період</h2>
            <span className="note pl-hint">{rows.length} {plural(rows.length, "витрата", "витрати", "витрат")} · тягніть за <Ui k="grip" size={12} /> щоб змінити порядок</span>
            <div className="pl-toolbar-btns">
              <button type="button" className="pl-btn" onClick={() => setDialog({ kind: "picker" })}>
                <Ui k="filter" />Категорії періоду<span className="pl-badge">{rows.length}</span>
              </button>
              <button type="button" className="pl-btn pri" onClick={() => setDialog({ kind: "create" })}>
                <Ui k="plus" stroke={2.4} />Створити витрату
              </button>
            </div>
          </div>

          {selIds.length ? (
            <div className="pl-bulk" role="region" aria-label="Дії з вибраними витратами">
              <span><b>Вибрано {selIds.length}</b> · план {money(selPlan)}</span>
              <button type="button" className="pl-btn small" onClick={() => setDialog({ kind: "move", ids: selIds })}><Ui k="arrow" />Перенести в інший період</button>
              <button type="button" className="pl-btn small" onClick={() => { setPaid(period, selIds, true).then(() => setSelected(new Set())).catch(() => {}); }}><Ui k="check" />Позначити оплаченими</button>
              <button type="button" className="pl-btn small danger" onClick={() => removeIds(selIds)}><Ui k="trash" />Прибрати з періоду</button>
              <button type="button" className="link" style={{ marginLeft: "auto" }} onClick={() => setSelected(new Set())}>Скасувати вибір</button>
            </div>
          ) : null}

          {groupOrder.map((gid) => {
            const g = GROUPS.find((x) => x.id === gid)!;
            const gr = byGroup(gid);
            if (!gr.length && !(drag?.kind === "cat")) return null;
            const ids = gr.map((r) => r.cat.id);
            const allSel = ids.length > 0 && ids.every((id) => selected.has(id));
            const paidN = gr.filter((r) => r.paid).length;
            const dropCls = drop?.kind === "group" && drop.id === gid && drag?.kind === "group" ? (drop.before ? " drop-before" : " drop-after") : "";
            const dropInto = drop?.kind === "group" && drop.id === gid && drag?.kind === "cat" ? " drop-into" : "";
            return (
              <section key={gid} className={`pl-group${dropCls}${dropInto}${drag?.kind === "group" && drag.id === gid ? " lifted" : ""}`}
                data-group={gid} aria-label={g.label} style={{ ["--c" as string]: `var(--g-${gid})` }}>
                <div className="pl-group-head">
                  {grip("group", gid, `група ${g.label}`)}
                  <input type="checkbox" className="pl-sel" aria-label={`Вибрати всі в групі ${g.label}`} checked={allSel}
                    disabled={!ids.length} onChange={(e) => toggleSel(ids, e.target.checked)} />
                  <span className="dot" style={{ background: `var(--g-${gid})` }} />
                  <h3>{g.label}</h3>
                  <span className="note">{gr.length} {plural(gr.length, "витрата", "витрати", "витрат")} · {paidN} оплачено</span>
                  <span style={{ flex: 1 }} />
                  <button type="button" className="pl-ib" aria-label={`Додати витрату в групу ${g.label}`}
                    onClick={() => setDialog({ kind: "create", group: gid })}><Ui k="plus" size={18} /></button>
                </div>

                {gr.length ? (
                  <div className="pl-rows" role="table" aria-label={`Витрати групи ${g.label}`}>
                    <div className="pl-row pl-row-h" role="row">
                      <span role="columnheader"><span className="sr">Порядок і вибір</span></span>
                      <span role="columnheader">Витрата</span>
                      <span role="columnheader" className="r">План, ₴</span>
                      <span role="columnheader" className="r pl-fact-col">Факт</span>
                      <span role="columnheader" className="c">Оплачено</span>
                      <span role="columnheader"><span className="sr">Дії</span></span>
                    </div>
                    {gr.map((r) => {
                      const c = r.cat;
                      const on = selected.has(c.id);
                      const dc = drop?.kind === "cat" && drop.id === c.id && drag?.id !== c.id ? (drop.before ? " drop-before" : " drop-after") : "";
                      return (
                        <div key={c.id} role="row" data-cat={c.id}
                          className={`pl-row${on ? " on" : ""}${dc}${drag?.kind === "cat" && drag.id === c.id ? " lifted" : ""}${!r.plan ? " noplan" : ""}`}>
                          <span role="cell" className="pl-lead">
                            {grip("cat", c.id, c.name)}
                            <input type="checkbox" className="pl-sel" aria-label={`Вибрати ${c.name}`} checked={on}
                              onChange={(e) => toggleSel([c.id], e.target.checked)} />
                          </span>
                          <span role="rowheader" className="pl-name">
                            <CatIcon k={iconFor(c)} grp={c.grp} />
                            {renaming === c.id ? (
                              <input className="input pl-rename" aria-label={`Нова назва для ${c.name}`} defaultValue={c.name} autoFocus maxLength={60}
                                onBlur={(e) => { const n = e.target.value.trim(); setRenaming(null); if (n && n !== c.name) updateCategory(c.id, { name: n }).catch(() => {}); }}
                                onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setRenaming(null); }} />
                            ) : (
                              <span className="pl-name-txt">
                                <b>{c.name}{c.archived ? <span className="note"> (в архіві)</span> : null}</b>
                                <small className="pl-fact-sub">факт {money(r.fact)}</small>
                              </span>
                            )}
                          </span>
                          <span role="cell" className="r">
                            <MoneyInput id={`plan-${c.id}`} label={`План: ${c.name}`} value={r.plan}
                              onSave={(n) => setPlan(period, c.id, { amount: n }).catch(() => {})} />
                          </span>
                          <span role="cell" className={`r pl-fact-col${r.fact > r.plan && r.plan > 0 ? " st-over" : !r.fact ? " muted" : ""}`}>{money(r.fact)}</span>
                          <span role="cell" className="c">
                            <input type="checkbox" className="check" aria-label={`Оплачено: ${c.name}`} checked={r.paid}
                              onChange={(e) => setPlan(period, c.id, { paid: e.target.checked }).catch(() => {})} />
                          </span>
                          <span role="cell" className="c pl-menu-wrap">
                            <button type="button" className="pl-ib" aria-label={`Дії: ${c.name}`} aria-haspopup="menu" aria-expanded={menu === c.id}
                              onClick={() => setMenu(menu === c.id ? null : c.id)}><Ui k="dots" size={18} /></button>
                            {menu === c.id ? (
                              <div className="pl-menu" role="menu" aria-label={`Дії з витратою ${c.name}`}>
                                <button role="menuitem" type="button" onClick={() => { setMenu(null); setDialog({ kind: "edit", cat: c }); }}><Ui k="pen" />Редагувати</button>
                                <button role="menuitem" type="button" onClick={() => { setMenu(null); setRenaming(c.id); }}><Ui k="rename" />Перейменувати</button>
                                <button role="menuitem" type="button" onClick={() => { setMenu(null); setDialog({ kind: "move", ids: [c.id] }); }}><Ui k="arrow" />Перенести в інший період</button>
                                <hr />
                                <button role="menuitem" type="button" className="danger" onClick={() => { setMenu(null); removeIds([c.id]); }}><Ui k="trash" />Прибрати з періоду</button>
                              </div>
                            ) : null}
                          </span>
                        </div>
                      );
                    })}
                    <div className="pl-row pl-row-total" role="row">
                      <span role="cell" />
                      <span role="rowheader" className="note">Разом</span>
                      <span role="cell" className="r"><b>{money(gr.reduce((s, r) => s + r.plan, 0))}</b></span>
                      <span role="cell" className="r pl-fact-col"><b>{money(gr.reduce((s, r) => s + r.fact, 0))}</b></span>
                      <span role="cell" />
                      <span role="cell" />
                    </div>
                  </div>
                ) : (
                  <p className="note pl-empty-drop">Перетягніть сюди, щоб перемістити в «{g.label}»</p>
                )}
              </section>
            );
          })}
        </div>

        <aside className="pl-aside">
          <Subscriptions />
          {free > 0 && left > 0 ? (
            <section className="pl-card">
              <h2>Вільно на день</h2>
              <span className="pl-v">{money(free / left)}</span>
              <p className="note" style={{ margin: 0 }}>Якщо більше нічого не планувати: {money(free)} ÷ {left} {plural(left, "день", "дні", "днів")}.</p>
            </section>
          ) : null}
        </aside>
      </div>

      {dialog?.kind === "picker" ? <CategoryPicker onClose={() => setDialog(null)} onCreate={() => setDialog({ kind: "create" })} /> : null}
      {dialog?.kind === "create" ? <ExpenseForm defaultGroup={dialog.group} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "edit" ? (
        <ExpenseForm cat={dialog.cat} onClose={() => setDialog(null)} onMove={(id) => setDialog({ kind: "move", ids: [id] })} />
      ) : null}
      {dialog?.kind === "move" ? (
        <MoveDialog ids={dialog.ids} onClose={() => setDialog(null)} onDone={() => { setDialog(null); setSelected(new Set()); }} />
      ) : null}
    </>
  );
}
