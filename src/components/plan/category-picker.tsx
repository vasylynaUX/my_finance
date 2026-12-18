"use client";

import { useMemo, useState } from "react";
import { useBudget } from "@/components/budget";
import { periodLabel, samePeriodLastMonth } from "@/lib/period";
import { GROUPS } from "@/lib/types";
import { CatIcon, Ui, iconFor } from "./icons";
import { Modal } from "./modal";

/** «Категорії на період»: які витрати показувати й планувати в цьому періоді. */
export function CategoryPicker({ onClose, onCreate }: { onClose: () => void; onCreate: () => void }) {
  const { period, activeCategories, hiddenIn, setHidden, groupOrder, plans, showToast } = useBudget();
  const [off, setOff] = useState<Set<string>>(() => hiddenIn(period));
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);

  const all = activeCategories;
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? all.filter((c) => c.name.toLowerCase().includes(s)) : all;
  }, [all, q]);
  const on = all.filter((c) => !off.has(c.id)).length;

  const toggle = (ids: string[], value: boolean) => setOff((prev) => {
    const n = new Set(prev);
    for (const id of ids) { if (value) n.delete(id); else n.add(id); }
    return n;
  });

  const prev = samePeriodLastMonth(period);
  const withPlan = (id: string) => plans.some((p) => p.period === period && p.category_id === id && p.amount > 0);

  async function apply() {
    const hidden = all.filter((c) => off.has(c.id)).map((c) => c.id);
    const losing = hidden.filter(withPlan).length;
    setBusy(true);
    try {
      await setHidden(period, hidden);
      showToast(losing ? `Застосовано. План ${losing} прихованих категорій обнулено.` : "Категорії періоду оновлено");
      onClose();
    } catch { setBusy(false); }
  }

  return (
    <Modal title="Категорії на період" sub={`${periodLabel(period)} · у плані будуть лише вибрані`} onClose={onClose} wide
      footer={
        <>
          <span className="note" style={{ flex: 1 }}>Вибрано <b style={{ color: "var(--ink)" }}>{on} з {all.length}</b></span>
          <button type="button" className="pl-btn" onClick={onClose}>Скасувати</button>
          <button type="button" className="pl-btn pri" disabled={busy} onClick={apply}>Застосувати</button>
        </>
      }>
      <div className="pl-form">
        <label className="pl-search">
          <Ui k="search" />
          <input aria-label="Знайти категорію" placeholder="Знайти категорію" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="pl-chips small">
          <button type="button" onClick={() => setOff(hiddenIn(prev))}>Як у минулому місяці</button>
          <button type="button" onClick={() => setOff(new Set())}>Вибрати всі</button>
          <button type="button" onClick={() => setOff(new Set(all.map((c) => c.id)))}>Зняти всі</button>
        </div>

        {groupOrder.map((gid) => {
          const g = GROUPS.find((x) => x.id === gid)!;
          const cs = shown.filter((c) => c.grp === gid);
          if (!cs.length) return null;
          const allOn = cs.every((c) => !off.has(c.id));
          return (
            <fieldset key={gid} className="pl-pick-group">
              <legend>
                <span className="dot" style={{ background: `var(--g-${gid})` }} />
                <span style={{ flex: 1 }}>{g.label}</span>
                <button type="button" className="link" onClick={() => toggle(cs.map((c) => c.id), !allOn)}>
                  {allOn ? "Зняти всі" : "Вибрати всі"}
                </button>
              </legend>
              <div className="pl-pick-grid">
                {cs.map((c) => {
                  const checked = !off.has(c.id);
                  return (
                    <label key={c.id} className="pl-pick" data-on={checked} style={{ ["--c" as string]: `var(--g-${gid})` }}>
                      <CatIcon k={iconFor(c)} grp={c.grp} size={34} />
                      <span>{c.name}</span>
                      <input type="checkbox" className="check" checked={checked} onChange={(e) => toggle([c.id], e.target.checked)} />
                    </label>
                  );
                })}
              </div>
            </fieldset>
          );
        })}
        {!shown.length ? <p className="note">Нічого не знайдено.</p> : null}

        <button type="button" className="pl-dashed" onClick={onCreate}><Ui k="plus" />Нова категорія</button>
      </div>
    </Modal>
  );
}
