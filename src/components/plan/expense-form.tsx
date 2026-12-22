"use client";

import { useState } from "react";
import { useBudget } from "@/components/budget";
import { CatIcon, ICON_KEYS, ICONS, Svg, iconFor } from "@/components/ui/icons";
import { ConfirmDelete, Modal } from "@/components/ui/kit";
import { money, num } from "@/lib/format";
import { groupHidden, parseMoney, planOf, visibleIn } from "@/lib/logic";
import { periodLabel } from "@/lib/period";
import type { Category } from "@/lib/types";

/** Створення або редагування витрати. З period — ще й план, факт і «Оплачено» на цей період. */
export function ExpenseForm({ cat, groupId, period, onClose, onMove }: {
  cat?: Category;
  groupId?: string;
  period?: string;
  onClose: () => void;
  onMove?: (id: string) => void;
}) {
  const b = useBudget();
  const { groupsSorted, catsOf, addCategory, updateCategory, archiveCategory, setPlan, addToPeriod, hideGroups, showToast } = b;
  const plan = cat && period ? planOf(b, period, cat.id) : undefined;

  const [name, setName] = useState(cat?.name ?? "");
  const [gid, setGid] = useState(cat?.group_id ?? groupId ?? groupsSorted[0]?.id ?? "");
  const [icon, setIcon] = useState(cat ? iconFor(cat) : "");
  const [amount, setAmount] = useState(plan?.amount ? num(plan.amount) : "");
  const [fact, setFact] = useState(plan?.fact != null ? num(plan.fact) : "");
  const [paid, setPaid] = useState(plan?.paid ?? false);
  const [auto, setAuto] = useState(cat?.auto ?? false);
  const [busy, setBusy] = useState(false);
  /** Наявна витрата, вибрана замість створення нової. */
  const [pick, setPick] = useState<Category | null>(null);

  const group = groupsSorted.find((g) => g.id === gid);
  // Витрати цієї категорії, яких ще немає в плані періоду.
  const existing = !cat && period ? catsOf(gid).filter((c) => !visibleIn(b, c, period)) : [];
  const choose = (c: Category | null) => {
    setPick(c);
    setName(c?.name ?? "");
    setIcon(c ? iconFor(c) : "");
    if (c) setAuto(c.auto);
  };
  const color = group?.color ?? "#A48BFF";
  const shownIcon = icon || iconFor({ icon: "", name });
  const planValue = parseMoney(amount) ?? 0;

  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    const n = name.trim();
    if (!n || !gid) return;
    setBusy(true);
    try {
      if (pick && period) {
        await addToPeriod(period, pick.id, { amount: planValue, fact: parseMoney(fact), paid });
        if (auto !== pick.auto) await updateCategory(pick.id, { auto });
        showToast(`«${pick.name}» додано в план`);
        onClose();
        return;
      }
      let id = cat?.id;
      if (cat) {
        const patch: Partial<Category> = {};
        if (n !== cat.name) patch.name = n;
        if (gid !== cat.group_id) patch.group_id = gid;
        if (icon && icon !== cat.icon) patch.icon = icon;
        if (auto !== cat.auto) patch.auto = auto;
        if (Object.keys(patch).length) await updateCategory(cat.id, patch);
      } else {
        id = (await addCategory({ name: n, group_id: gid, icon: shownIcon, auto })).id;
      }
      if (id && period) {
        // Категорію прибрали з «Плану», а витрату додали саме туди: повертаємо категорію.
        if (gid !== cat?.group_id && groupHidden(b, gid, period)) await hideGroups(period, [gid], false);
        const f = parseMoney(fact);
        // Нова витрата одразу потрапляє в план поточного періоду.
        if (!cat || planValue !== (plan?.amount ?? 0) || f !== (plan?.fact ?? null) || paid !== (plan?.paid ?? false)) {
          await setPlan(period, id, { amount: planValue, fact: f, paid });
        }
      }
      showToast(cat ? `Збережено: ${n}` : `Додано витрату «${n}»`);
      onClose();
    } catch { setBusy(false); }
  }

  return (
    <Modal title={cat ? "Редагувати витрату" : "Нова витрата"}
      sub={period ? `План на ${periodLabel(period)}` : "Назва, іконка й категорія"} onClose={onClose}
      footer={
        <>
          {cat ? (
            <>
              <ConfirmDelete question={`Видалити «${cat.name}»? В історії вона лишиться.`} busy={busy}
                onYes={async () => { setBusy(true); try { await archiveCategory(cat.id); onClose(); } catch { setBusy(false); } }} />
              {onMove ? <button type="button" className="btn" onClick={() => onMove(cat.id)}>Перенести…</button> : null}
            </>
          ) : null}
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>Скасувати</button>
          <button type="submit" form="expense-form" className="btn pri" disabled={busy || !name.trim()}>{cat ? "Зберегти" : pick ? "Додати в план" : "Створити"}</button>
        </>
      }>
      <form id="expense-form" onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div className="preview">
          <CatIcon k={shownIcon} color={color} size={48} />
          <div><b>{name.trim() || "Нова витрата"}</b><span>{group?.name}{period ? ` · план ${money(planValue)}` : ""}</span></div>
        </div>
        <fieldset className="field">
          <legend className="lb">Категорія</legend>
          <div className="chips">
            {groupsSorted.map((g) => (
              <button key={g.id} type="button" aria-pressed={gid === g.id} onClick={() => { setGid(g.id); if (pick) choose(null); }} style={{ ["--c" as string]: g.color }}>
                <span className="dot" style={{ background: g.color, width: 8, height: 8 }} />{g.name}
              </button>
            ))}
          </div>
        </fieldset>
        {!cat && period ? (
          <fieldset className="field">
            <legend className="lb">Вибрати з наявних у «{group?.name}»</legend>
            {existing.length ? (
              <div className="chips">
                {existing.map((c) => (
                  <button key={c.id} type="button" aria-pressed={pick?.id === c.id} style={{ ["--c" as string]: color }}
                    onClick={() => choose(pick?.id === c.id ? null : c)}>
                    <Svg k={iconFor(c)} size={16} />{c.name}
                  </button>
                ))}
              </div>
            ) : <p className="lb" style={{ margin: 0 }}>Усі витрати цієї категорії вже в плані. Створіть нову нижче.</p>}
          </fieldset>
        ) : null}
        {pick ? null : (
          <>
        <div className="field">
          <label className="lb" htmlFor="ef-name">Назва</label>
          <input id="ef-name" className="input" value={name} maxLength={60} autoFocus={!cat}
            placeholder="Наприклад, Спортзал" onChange={(e) => setName(e.target.value)} />
        </div>
        <fieldset className="field">
          <legend className="lb">Іконка · {ICON_KEYS.length} на вибір</legend>
          <div className="icons" style={{ ["--c" as string]: color }}>
            {ICON_KEYS.map((k) => (
              <button key={k} type="button" aria-label={`Іконка: ${ICONS[k].label}`} title={ICONS[k].label}
                aria-pressed={shownIcon === k} onClick={() => setIcon(k)}>
                <Svg k={k} size={20} />
              </button>
            ))}
          </div>
        </fieldset>
          </>
        )}
        {period ? (
          <>
            <div className="two">
              <div className="field">
                <label className="lb" htmlFor="ef-plan">План, ₴</label>
                <input id="ef-plan" className="input right" inputMode="decimal" placeholder="0" value={amount}
                  style={{ fontWeight: 600 }} onChange={(e) => setAmount(e.target.value)} />
              </div>
              <div className="field">
                <label className="lb" htmlFor="ef-fact">Факт, ₴</label>
                <input id="ef-fact" className="input right" inputMode="decimal" placeholder="—" value={fact}
                  onChange={(e) => setFact(e.target.value)} />
              </div>
            </div>
            <label className="toggle">
              <input type="checkbox" className="ck" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
              <span>Оплачено</span><span className="lb">можна позначити й у списку</span>
            </label>
          </>
        ) : null}
        <label className="toggle">
          <input type="checkbox" className="sel" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
          <span>Додавати в кожен новий період</span>
        </label>
      </form>
    </Modal>
  );
}
