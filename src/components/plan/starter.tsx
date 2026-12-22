"use client";

import { useState } from "react";
import { useBudget } from "@/components/budget";
import { CatIcon, Svg, Ui } from "@/components/ui/icons";
import { plural } from "@/lib/logic";
import { lifeHint, STARTER_LIFE, starterChosen, starterHasDebt, starterShown, toggleItem, toggleLife, type StarterPick } from "@/lib/starter";

const spend = (n: number) => `${n} ${plural(n, "витрату", "витрати", "витрат")}`;

/** Вибір стартового набору для акаунта без витрат. Поки не натиснуто «Додати», нічого не зберігається. */
export function StarterPicker({ pick, onPick, onAdd, onScratch }: {
  pick: StarterPick;
  onPick: (p: StarterPick) => void;
  onAdd: () => Promise<void>;
  onScratch: () => void;
}) {
  const { groupsSorted } = useBudget();
  const [busy, setBusy] = useState(false);
  const shown = starterShown(pick);
  const n = starterChosen(pick).length;
  const debt = starterHasDebt(pick);
  // «Борги» тут наприкінці: у набір вони нічого не додають.
  const groups = groupsSorted.filter((g) => g.tag).sort((a, b) => Number(a.tag === "debt") - Number(b.tag === "debt"));

  async function add() {
    setBusy(true);
    try { await onAdd(); } catch { setBusy(false); }
  }

  return (
    <section className="starter" aria-labelledby="starter-title">
      <div>
        <h2 id="starter-title">Зберіть свій список витрат</h2>
        <p>Ми підготували основу. Залиште те, що вам підходить, і додайте своє.</p>
      </div>
      <div className="starter-cols">
        <section className="card pad starter-set" aria-labelledby="starter-set">
          <div className="starter-head"><h3 id="starter-set">Ваш набір</h3><p>Це є майже в кожного. Натисніть, щоб зняти зайве.</p></div>
          {groups.map((g) => (
            <div key={g.id} role="group" aria-label={g.name} className="starter-grp">
              <span className="starter-grp-t"><span className="dot" style={{ background: g.color }} />{g.name}</span>
              {g.tag === "debt" ? (
                <p className={debt ? "starter-debt" : undefined}>{debt ? "Суму й графік платежів заповните наступним кроком" : "Порожньо, доки не додасте борг"}</p>
              ) : (
                <div className="chips starter-chips" style={{ "--c": g.color } as React.CSSProperties}>
                  {shown.filter((x) => x.tag === g.tag).map((x) => {
                    const on = !pick.off.includes(x.name);
                    return (
                      <button key={x.name} type="button" aria-pressed={on} onClick={() => onPick(toggleItem(pick, x.name))}>
                        <Svg k={x.icon} size={18} />{x.name}<Ui k={on ? "check" : "plus"} size={14} />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </section>
        <section className="card pad starter-life" aria-labelledby="starter-life">
          <div className="starter-head"><h3 id="starter-life">Що ще є у вашому житті?</h3><p>Позначте своє, і потрібні витрати з&apos;являться в наборі.</p></div>
          <div className="starter-opts">
            {STARTER_LIFE.map((l) => {
              const on = pick.life.includes(l.key);
              return (
                <button key={l.key} type="button" aria-pressed={on} onClick={() => onPick(toggleLife(pick, l.key))}>
                  <Svg k={l.icon} size={20} />
                  <span><b>{l.name}</b><small>{lifeHint(l)}</small></span>
                  <Ui k={on ? "check" : "plus"} size={14} />
                </button>
              );
            })}
          </div>
        </section>
      </div>
      <div className="starter-bar">
        <p>Суми поки порожні. Назви, категорії й самі витрати можна змінити будь-коли.</p>
        <button type="button" className="btn" disabled={busy} onClick={onScratch}>Почати з нуля</button>
        <button type="button" className="btn pri" disabled={busy || !n} onClick={add}>{n ? `Додати ${spend(n)}` : "Виберіть хоч одну витрату"}</button>
      </div>
    </section>
  );
}

/** Що додано щойно: щоб можна було повернутися до вибору, поки людина нічого не заповнила. */
export type StarterAdded = { ids: string[]; debt: boolean };

/** Підказка після додавання: що робити далі, повернення до вибору, форма боргу. */
export function StarterDone({ added, onBack, onDebt, onClose }: { added: StarterAdded; onBack: () => void; onDebt: () => void; onClose: () => void }) {
  const { categories, plans, debts } = useBudget();
  const mine = new Set(added.ids);
  const left = categories.filter((c) => mine.has(c.id) && !c.archived).length;
  // Повернення видаляє щойно додані витрати, тому лише доки в них немає сум, а поруч немає інших витрат.
  const canBack = !plans.some((p) => mine.has(p.category_id) && (p.amount || p.fact != null || p.paid))
    && !categories.some((c) => !c.archived && !mine.has(c.id));
  if (!left) return null;
  return (
    <>
      <div className="starter-note ok" role="status">
        <Ui k="check" size={20} stroke={2.4} />
        <span><b>Додано {spend(left)}</b><small>Тепер впишіть, скільки плануєте витратити.</small></span>
        {canBack ? <button type="button" className="btn" onClick={onBack}>Повернутися до вибору</button> : null}
        <button type="button" className="ib" aria-label="Закрити підказку" onClick={onClose}><Ui k="close" size={18} /></button>
      </div>
      {added.debt && !debts.length ? (
        <div className="starter-note debt">
          <CatIcon k="card" color="#FF9A9A" size={34} />
          <span><b>Додайте кредит чи розстрочку</b><small>Впишіть суму й дату платежу, а графік порахуємо ми.</small></span>
          <button type="button" className="btn" onClick={onDebt}>Заповнити борг</button>
        </div>
      ) : null}
    </>
  );
}
