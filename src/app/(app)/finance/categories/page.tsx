"use client";

import { useState } from "react";
import { useBudget } from "@/components/budget";
import { CategoryForm } from "@/components/category-form";
import { DebtForm } from "@/components/plan/debt-form";
import { ExpenseForm } from "@/components/plan/expense-form";
import { StarterPicker } from "@/components/plan/starter";
import { useDnd } from "@/components/ui/dnd";
import { CatIcon, Ui, iconFor } from "@/components/ui/icons";
import { Chip, Menu } from "@/components/ui/kit";
import { plural } from "@/lib/logic";
import { EMPTY_PICK, starterChosen, starterHasDebt } from "@/lib/starter";
import { tagLabel, type Category, type Group } from "@/lib/types";

type Dialog = { kind: "group"; group?: Group } | { kind: "expense"; cat?: Category; groupId?: string } | { kind: "debt" };

/** Сховище всіх категорій і витрат. Звідси їх бере «План». */
export default function CategoriesPage() {
  const b = useBudget();
  const { groupsSorted, catsOf, categories, reorderGroups, reorderCategories, updateGroup, archiveCategory, updateCategory, showToast, addStarter, debts, debtGroup } = b;
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [pick, setPick] = useState(EMPTY_PICK);
  const [q, setQ] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);

  const order = {
    groups: groupsSorted.map((g) => g.id),
    items: groupsSorted.flatMap((g) => catsOf(g.id).map((c) => ({ id: c.id, group_id: g.id }))),
  };
  const dnd = useDnd(order, (next, drag) => {
    if (drag.kind === "group") reorderGroups(next.groups).catch(() => {});
    else {
      const c = categories.find((x) => x.id === drag.id);
      const to = next.items.find((x) => x.id === drag.id)?.group_id;
      reorderCategories(next.items).then(() => {
        if (c && to && to !== c.group_id) showToast(`«${c.name}» тепер у «${groupsSorted.find((g) => g.id === to)?.name}»`);
      }).catch(() => {});
    }
  });

  const query = q.trim().toLowerCase();
  const total = categories.filter((c) => !c.archived).length;
  const customN = groupsSorted.filter((g) => !g.tag).length;

  function renameGroup(g: Group, name: string) {
    setRenaming(null);
    const n = name.trim();
    if (n && n !== g.name) updateGroup(g.id, { name: n }).then(() => showToast(`Перейменовано на «${n}»`)).catch(() => {});
  }

  return (
    <main className="wrap narrow">
      <div className="row" style={{ alignItems: "flex-end", gap: 16 }}>
        <div className="page-title spacer">
          <h1>Категорії</h1>
          <p>{groupsSorted.length} {plural(groupsSorted.length, "категорія", "категорії", "категорій")} · {total} {plural(total, "витрата", "витрати", "витрат")}. Шість постійних категорій є завжди{customN ? ", поруч — ваші" : ""}.</p>
        </div>
        <button type="button" className="btn" onClick={() => setDialog({ kind: "group" })}><Ui k="plus" />Нова категорія</button>
        <button type="button" className="btn pri" onClick={() => setDialog({ kind: "expense" })}><Ui k="plus" stroke={2.4} />Нова витрата</button>
      </div>
      <label className="search"><Ui k="search" />
        <input aria-label="Пошук витрат і категорій" placeholder="Знайти витрату чи категорію" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      <p className="lb" style={{ margin: 0 }}>Тягніть за <Ui k="grip" size={12} />, щоб змінити порядок категорій і витрат або перенести витрату в іншу категорію. Новий порядок одразу видно на «Плані».</p>

      {!total ? (
        <StarterPicker pick={pick} onPick={setPick} onScratch={() => setDialog({ kind: "expense" })}
          onAdd={async () => {
            const n = (await addStarter(starterChosen(pick))).length;
            showToast(`Додано ${n} ${plural(n, "витрату", "витрати", "витрат")}. Суми впишіть на «Плані»`);
            if (starterHasDebt(pick)) setDialog({ kind: "debt" });
          }} />
      ) : null}

      {groupsSorted.map((g) => {
        const all = catsOf(g.id);
        const groupHit = !query || g.name.toLowerCase().includes(query);
        const cs = groupHit ? all : all.filter((c) => c.name.toLowerCase().includes(query));
        if (query && !cs.length && !groupHit) return null;
        return (
          <section key={g.id} className={`cblock ${g.tag ? "" : "custom"} ${dnd.cls("group", g.id)}`} data-group={g.id} aria-label={g.name}>
            <div className="cblock-head">
              {dnd.grip("group", g.id, `категорія ${g.name}`)}
              <span className="dot" style={{ background: g.color, width: 12, height: 12 }} />
              {renaming === g.id ? (
                <input className="inline-name" defaultValue={g.name} autoFocus maxLength={40} aria-label={`Нова назва для ${g.name}`}
                  onBlur={(e) => renameGroup(g, e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setRenaming(null); }} />
              ) : <h2>{g.name}</h2>}
              {g.tag ? <Chip color="#C9CBD1" bg="#26282E">постійна · {tagLabel(g.tag)}</Chip> : <Chip color="var(--acc-txt)" bg="var(--acc-bg)">ваша категорія</Chip>}
              <span className="lb">{all.length} {plural(all.length, "витрата", "витрати", "витрат")}</span>
              <span className="spacer" />
              <button type="button" className="ib" aria-label={`Перейменувати категорію ${g.name}`} title="Перейменувати" onClick={() => setRenaming(g.id)}><Ui k="rename" size={18} /></button>
              <button type="button" className="ib" aria-label={`Змінити категорію ${g.name}`} title="Назва й колір" onClick={() => setDialog({ kind: "group", group: g })}><Ui k="pen" size={18} /></button>
              <button type="button" className="ib" aria-label={`Додати витрату в категорію ${g.name}`} onClick={() => setDialog({ kind: "expense", groupId: g.id })}><Ui k="plus" size={18} /></button>
            </div>
            {cs.length ? (
              <ul className="clist">
                {cs.map((c) => {
                  const debt = debts.find((d) => d.category_id === c.id);
                  return (
                    <li key={c.id} data-item={c.id} className={dnd.cls("item", c.id)}>
                      {dnd.grip("item", c.id, c.name)}
                      <CatIcon k={iconFor(c)} color={g.color} size={34} />
                      <span className="nm">{c.name}
                        {!c.auto || debt ? <small>{debt ? "борг з графіком платежів" : "лише в періодах, куди її додали"}</small> : null}
                      </span>
                      <button type="button" className="ib small" aria-label={`Редагувати ${c.name}`} onClick={() => setDialog({ kind: "expense", cat: c })}><Ui k="pen" /></button>
                      <Menu label={`Дії: ${c.name}`} items={[
                        { label: "Редагувати", icon: "pen", run: () => setDialog({ kind: "expense", cat: c }) },
                        { label: c.auto ? "Не додавати в нові періоди" : "Додавати в кожен новий період", icon: "cal", run: () => { updateCategory(c.id, { auto: !c.auto }).catch(() => {}); } },
                        "sep",
                        { label: "Видалити", icon: "trash", danger: true, run: () => { archiveCategory(c.id).catch(() => {}); } },
                      ]} />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="hint">{query ? "Нічого не знайдено." : "Перетягніть сюди витрати з інших категорій або додайте нову кнопкою «+»."}</p>
            )}
          </section>
        );
      })}

      <button type="button" className="dashed" style={{ height: 56 }} onClick={() => setDialog({ kind: "group" })}><Ui k="plus" />Нова категорія</button>

      {dialog?.kind === "group" ? <CategoryForm group={dialog.group} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "expense" ? <ExpenseForm cat={dialog.cat} groupId={dialog.groupId} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "debt" ? <DebtForm onClose={() => setDialog(null)} onExpense={() => setDialog({ kind: "expense", groupId: debtGroup?.id })} /> : null}
    </main>
  );
}
