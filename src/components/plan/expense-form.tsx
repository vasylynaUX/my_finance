"use client";

import { useState } from "react";
import { useBudget } from "@/components/budget";
import { money } from "@/lib/format";
import { periodLabel } from "@/lib/period";
import type { Category, Group } from "@/lib/types";
import { GROUPS } from "@/lib/types";
import { CatIcon, ICON_KEYS, ICONS, Svg, Ui, iconFor } from "./icons";
import { Modal } from "./modal";

/** Створення або редагування витрати (категорії) разом з її планом на поточний період. */
export function ExpenseForm({ cat, defaultGroup, onClose, onMove }: {
  cat?: Category;
  defaultGroup?: Group;
  onClose: () => void;
  onMove?: (id: string) => void;
}) {
  const { period, plans, txns, addCategories, updateCategory, setPlan, planTools, showToast } = useBudget();
  const plan = cat ? plans.find((p) => p.period === period && p.category_id === cat.id) : undefined;
  const fact = cat ? txns.filter((t) => t.period === period && t.kind === "expense" && t.category_id === cat.id).reduce((s, t) => s + t.amount, 0) : 0;

  const [name, setName] = useState(cat?.name ?? "");
  const [grp, setGrp] = useState<Group>(cat?.grp ?? defaultGroup ?? "required");
  const [icon, setIcon] = useState(cat ? iconFor(cat) : "");
  const [amount, setAmount] = useState(plan?.amount ? String(plan.amount) : "");
  const [paid, setPaid] = useState(plan?.paid ?? false);
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);

  const shownIcon = icon || iconFor({ icon: "", name, grp });

  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    const n = name.trim();
    if (!n) return;
    const value = Number(amount.replace(",", ".").replace(/\s/g, "")) || 0;
    setBusy(true);
    try {
      let id = cat?.id;
      if (cat) {
        const patch: Partial<Category> = {};
        if (n !== cat.name) patch.name = n;
        if (grp !== cat.grp) patch.grp = grp;
        if (icon && icon !== cat.icon) patch.icon = icon;
        if (Object.keys(patch).length) await updateCategory(cat.id, patch);
      } else {
        const [made] = await addCategories([{ name: n, grp, icon: icon || undefined }]);
        id = made?.id;
      }
      if (id && (value !== (plan?.amount ?? 0) || paid !== (plan?.paid ?? false))) {
        await setPlan(period, id, { amount: value, paid });
      }
      showToast(cat ? `Збережено: ${n}` : `Додано витрату «${n}»`);
      onClose();
    } catch {
      setBusy(false);
    }
  }

  async function remove() {
    if (!cat) return;
    setBusy(true);
    try {
      await updateCategory(cat.id, { archived: true });
      showToast(`«${cat.name}» видалено`, { label: "Повернути", run: () => { updateCategory(cat.id, { archived: false }).catch(() => {}); } });
      onClose();
    } catch { setBusy(false); }
  }

  return (
    <Modal title={cat ? "Редагувати витрату" : "Нова витрата"} sub={`План на ${periodLabel(period)}`} onClose={onClose}
      footer={
        <>
          {cat ? (
            confirmDel ? (
              <span className="pl-confirm">
                Видалити «{cat.name}» з усіх періодів?
                <button type="button" className="pl-btn danger" disabled={busy} onClick={remove}>Так, видалити</button>
                <button type="button" className="pl-btn" onClick={() => setConfirmDel(false)}>Ні</button>
              </span>
            ) : (
              <>
                <button type="button" className="pl-btn danger" onClick={() => setConfirmDel(true)}><Ui k="trash" />Видалити</button>
                {onMove ? <button type="button" className="pl-btn" onClick={() => onMove(cat.id)}>Перенести…</button> : null}
              </>
            )
          ) : null}
          <span style={{ flex: 1 }} />
          <button type="button" className="pl-btn" onClick={onClose}>Скасувати</button>
          <button type="submit" form="expense-form" className="pl-btn pri" disabled={busy || !name.trim()}>
            {cat ? "Зберегти" : "Створити"}
          </button>
        </>
      }>
      <form id="expense-form" className="pl-form" onSubmit={save}>
        <div className="pl-preview">
          <CatIcon k={shownIcon} grp={grp} size={48} />
          <div><b>{name.trim() || "Нова витрата"}</b><span>{GROUPS.find((g) => g.id === grp)?.label} · план {money(Number(amount.replace(",", ".").replace(/\s/g, "")) || 0)}</span></div>
        </div>

        <div className="pl-field">
          <label className="label" htmlFor="ef-name">Назва</label>
          <input id="ef-name" className="input" value={name} maxLength={60} autoFocus={!cat}
            placeholder="Наприклад, Спортзал" onChange={(e) => setName(e.target.value)} />
        </div>

        <fieldset className="pl-field">
          <legend className="label">Іконка{!planTools ? " (запрацює після оновлення бази)" : ""}</legend>
          <div className="pl-icons">
            {ICON_KEYS.map((k) => (
              <button key={k} type="button" aria-label={ICONS[k].label} aria-pressed={shownIcon === k}
                disabled={!planTools} onClick={() => setIcon(k)}>
                <Svg k={k} size={20} />
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="pl-field">
          <legend className="label">Група</legend>
          <div className="pl-chips">
            {GROUPS.map((g) => (
              <button key={g.id} type="button" aria-pressed={grp === g.id} onClick={() => setGrp(g.id)}
                style={{ ["--c" as string]: `var(--g-${g.id})` }}>
                <span className="dot" style={{ background: `var(--g-${g.id})` }} />{g.label}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="pl-two">
          <div className="pl-field">
            <label className="label" htmlFor="ef-plan">План, ₴</label>
            <input id="ef-plan" className="input" inputMode="decimal" placeholder="0" value={amount}
              style={{ textAlign: "right", fontWeight: 700 }} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="pl-field">
            <span className="label">Факт</span>
            <div className="pl-readonly">{money(fact)}</div>
            <span className="note" style={{ fontSize: 12 }}>рахується з операцій</span>
          </div>
        </div>

        <label className="pl-toggle">
          <input type="checkbox" className="check" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
          <span>Оплачено</span>
        </label>
      </form>
    </Modal>
  );
}
