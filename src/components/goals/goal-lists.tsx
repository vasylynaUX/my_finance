"use client";

import { useState } from "react";
import { useBudget } from "@/components/budget";
import { useGoals } from "@/components/goals/provider";
import { useDnd } from "@/components/ui/dnd";
import { Ui } from "@/components/ui/icons";
import { ConfirmDelete, Modal } from "@/components/ui/kit";
import { money } from "@/lib/format";
import { dayLabel, PRIORITIES, PRIORITY_SHORT, sortByOrder, sortGoals, type Goal, type GoalList, type Priority } from "@/lib/goals";
import { parseMoney, plural, sum } from "@/lib/logic";
import { todayIso } from "@/lib/period";

/** Списки цілей на рік з пріоритетами. Ціль з ціною рахує накопичене з фактів витрати бюджету. */
export function GoalLists({ year }: { year: number }) {
  const g = useGoals();
  const lists = sortByOrder(g.lists.filter((l) => l.year === year));
  const [picked, setPicked] = useState<string | null>(null);
  const [listForm, setListForm] = useState<GoalList | "new" | null>(null);
  const list = lists.find((l) => l.id === picked) ?? lists[0];

  if (!lists.length) {
    return (
      <div className="card pad" style={{ alignItems: "flex-start" }}>
        <h2>Списку цілей на {year} ще немає</h2>
        <p className="lb" style={{ margin: 0 }}>Створи список і запиши, що хочеш зробити цього року. Пріоритет можна змінити будь-коли.</p>
        <button type="button" className="btn pri" onClick={() => g.addList(year, `Головне у ${year}`).then(setPicked).catch(() => {})}><Ui k="plus" />Створити список</button>
      </div>
    );
  }

  return (
    <div className="goals-split">
      <aside className="goal-aside" aria-label="Мої списки">
        <span className="lb">Мої списки</span>
        {lists.map((l) => {
          const gs = g.goals.filter((x) => x.list_id === l.id);
          const done = gs.filter((x) => x.done_at).length;
          return (
            <button key={l.id} type="button" className="list-btn" aria-pressed={l.id === list.id} onClick={() => setPicked(l.id)}>
              <span className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}><b>{l.name}</b><span className="num">{done}/{gs.length}</span></span>
              <span className="track thin"><span style={{ width: `${gs.length ? (done / gs.length) * 100 : 0}%` }} /></span>
            </button>
          );
        })}
        <button type="button" className="dashed" onClick={() => setListForm("new")}><Ui k="plus" />Новий список</button>
      </aside>
      <GoalListView key={list.id} list={list} onEdit={() => setListForm(list)} />
      {listForm ? <ListForm list={listForm === "new" ? null : listForm} year={year} onClose={() => setListForm(null)} onMade={setPicked} /> : null}
    </div>
  );
}

function GoalListView({ list, onEdit }: { list: GoalList; onEdit: () => void }) {
  const g = useGoals();
  const goals = sortGoals(g.goals.filter((x) => x.list_id === list.id));
  const done = goals.filter((x) => x.done_at).length;
  const [title, setTitle] = useState("");
  const [prio, setPrio] = useState<Priority>("medium");
  const [form, setForm] = useState<Goal | null>(null);

  const order = { groups: PRIORITIES.map((p) => p.key as string), items: goals.map((x) => ({ id: x.id, group_id: x.priority as string })) };
  const dnd = useDnd(order, (next) => {
    g.reorderGoals(next.items.map((x) => ({ id: x.id, priority: x.group_id as Priority }))).catch(() => {});
  });

  function add() {
    const t = title.trim();
    if (!t) return;
    setTitle("");
    g.addGoal({ list_id: list.id, title: t, priority: prio }).catch(() => {});
  }

  return (
    <div className="goal-main">
      <div className="toolbar">
        <h2>{list.name}</h2>
        <span className="lb">виконано {done} з {goals.length}</span>
        <span className="spacer" />
        <button type="button" className="ib" aria-label={`Змінити список «${list.name}»`} onClick={onEdit}><Ui k="pen" /></button>
      </div>
      <form className="card goal-add" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input className="input" aria-label="Нова ціль" placeholder="Нова ціль, наприклад «Пробігти півмарафон»" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        <select className="input" aria-label="Пріоритет нової цілі" value={prio} onChange={(e) => setPrio(e.target.value as Priority)} style={{ width: 150 }}>
          {PRIORITIES.map((p) => <option key={p.key} value={p.key}>{PRIORITY_SHORT[p.key]}</option>)}
        </select>
        <button type="submit" className="btn pri" disabled={!title.trim()}>Додати</button>
      </form>
      {goals.length === 0 ? <p className="empty">У списку ще немає цілей. Додай першу вище.</p> : null}
      {PRIORITIES.map((p) => {
        const gs = goals.filter((x) => x.priority === p.key);
        if (!gs.length && !dnd.drag) return null;
        return (
          <section key={p.key} className={`grp goal-grp ${dnd.cls("group", p.key)}`} data-group={p.key} aria-label={p.label}>
            <div className="goal-grp-head"><span className="dot" style={{ background: p.color }} /><h3>{p.label}</h3><span className="spacer" /><span className="lb">{gs.length} {plural(gs.length, "ціль", "цілі", "цілей")}</span></div>
            <ul className="goal-ul">
              {gs.map((x) => <GoalRow key={x.id} goal={x} grip={dnd.grip("item", x.id, x.title)} cls={dnd.cls("item", x.id)} onEdit={() => setForm(x)} />)}
              {!gs.length ? <li className="empty" style={{ padding: 12 }}>Перетягни сюди</li> : null}
            </ul>
          </section>
        );
      })}
      {form ? <GoalForm goal={form} onClose={() => setForm(null)} /> : null}
    </div>
  );
}

/** Скільки накопичено на ціль: сума фактів прив'язаної витрати за всі періоди. */
function useSaved(goal: Goal) {
  const { plans, categories } = useBudget();
  const cat = goal.category_id ? categories.find((c) => c.id === goal.category_id) : undefined;
  const saved = cat ? sum(plans.filter((p) => p.category_id === cat.id).map((p) => p.fact ?? 0)) : 0;
  return { cat, saved };
}

function GoalRow({ goal, grip, cls, onEdit }: { goal: Goal; grip: React.ReactNode; cls: string; onEdit: () => void }) {
  const g = useGoals();
  const { cat, saved } = useSaved(goal);
  const meta = [goal.note, goal.done_at ? `виконано ${dayLabel(goal.done_at)}` : goal.due ? `до ${dayLabel(goal.due)}` : ""].filter(Boolean).join(" · ");
  const pct = goal.amount ? Math.min(100, Math.round((saved / goal.amount) * 100)) : 0;
  return (
    <li data-item={goal.id} className={`goal-li ${cls}`}>
      {grip}
      <input type="checkbox" className="ck" checked={!!goal.done_at} aria-label={`Виконано: ${goal.title}`}
        onChange={(e) => g.updateGoal(goal.id, { done_at: e.target.checked ? todayIso() : null }).catch(() => {})} />
      <div className="goal-body">
        <span className={goal.done_at ? "goal-title done" : "goal-title"}>{goal.title}</span>
        {meta ? <small>{meta}</small> : null}
        {goal.amount ? (
          <div className="goal-money">
            <div className="row" style={{ justifyContent: "space-between", fontSize: 13 }}>
              <span className="num"><b>{money(saved)}</b> <span className="lb">з {money(goal.amount)}</span></span>
              <span className={cat ? "ok-t" : "lb"}>{cat ? `накопичення: ${cat.name}` : "не прив'язано до бюджету"}</span>
            </div>
            <div className="track thin"><div style={{ width: `${pct}%`, background: "var(--ok)" }} /></div>
          </div>
        ) : null}
      </div>
      <button type="button" className="ib small" aria-label={`Змінити ціль «${goal.title}»`} onClick={onEdit}><Ui k="pen" /></button>
      <button type="button" className="ib small danger" aria-label={`Видалити ціль «${goal.title}»`} onClick={() => g.removeGoal(goal.id).catch(() => {})}><Ui k="trash" /></button>
    </li>
  );
}

function GoalForm({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const g = useGoals();
  const b = useBudget();
  const savingsGroup = b.groupsSorted.find((x) => x.tag === "savings");
  const options = b.groupsSorted.flatMap((gr) => b.catsOf(gr.id).map((c) => ({ id: c.id, name: c.name, group: gr.name })));
  const [title, setTitle] = useState(goal.title);
  const [note, setNote] = useState(goal.note);
  const [priority, setPriority] = useState<Priority>(goal.priority);
  const [due, setDue] = useState(goal.due ?? "");
  const [amount, setAmount] = useState(goal.amount ? String(goal.amount) : "");
  const [link, setLink] = useState<string>(goal.category_id ?? (goal.amount ? "" : "new"));
  const [busy, setBusy] = useState(false);
  const amt = parseMoney(amount);

  async function save() {
    if (!title.trim()) return;
    setBusy(true);
    try {
      let category_id: string | null = amt ? link || null : goal.category_id;
      if (amt && link === "new" && savingsGroup) {
        const c = await b.addCategory({ name: title.trim().slice(0, 60), group_id: savingsGroup.id, icon: "piggy", auto: false });
        category_id = c.id;
        b.showToast(`У «Накопиченнях» з'явилась витрата «${c.name}»`);
      }
      await g.updateGoal(goal.id, { title: title.trim(), note: note.trim(), priority, due: due || null, amount: amt && amt > 0 ? amt : null, category_id: amt ? category_id : null });
      onClose();
    } catch { setBusy(false); }
  }

  return (
    <Modal title="Ціль" onClose={onClose} width={560}
      footer={<><ConfirmDelete question="Видалити ціль?" onYes={() => { onClose(); g.removeGoal(goal.id).catch(() => {}); }} /><span className="spacer" />
        <button type="button" className="btn" onClick={onClose}>Скасувати</button>
        <button type="button" className="btn pri" disabled={busy || !title.trim()} onClick={save}>Зберегти</button></>}>
      <label className="field"><span className="lb">Назва</span><input className="input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="field"><span className="lb">Нотатка (необов&apos;язково)</span><textarea className="input area" rows={2} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} /></label>
      <fieldset className="field"><legend className="lb">Пріоритет</legend>
        <div className="seg grid3" role="radiogroup" aria-label="Пріоритет">
          {PRIORITIES.map((p) => <button key={p.key} type="button" role="radio" aria-checked={priority === p.key} onClick={() => setPriority(p.key)}>{PRIORITY_SHORT[p.key]}</button>)}
        </div>
      </fieldset>
      <div className="two">
        <label className="field"><span className="lb">Термін (необов&apos;язково)</span><input className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>
        <label className="field"><span className="lb">Скільки коштує, ₴ (необов&apos;язково)</span><input className="input right" inputMode="decimal" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      </div>
      {amt ? (
        <label className="field"><span className="lb">Звідки рахувати накопичене</span>
          <select className="input" value={link} onChange={(e) => setLink(e.target.value)}>
            {savingsGroup ? <option value="new">Створити витрату «{title.trim() || "Ціль"}» у «{savingsGroup.name}»</option> : null}
            <option value="">Не прив&apos;язувати до бюджету</option>
            {options.map((o) => <option key={o.id} value={o.id}>{o.group}: {o.name}</option>)}
          </select>
          <span className="lb">Накопичене = сума фактів цієї витрати на «Плані» за всі періоди.</span>
        </label>
      ) : null}
    </Modal>
  );
}

function ListForm({ list, year, onClose, onMade }: { list: GoalList | null; year: number; onClose: () => void; onMade: (id: string) => void }) {
  const g = useGoals();
  const [name, setName] = useState(list?.name ?? "");
  const n = g.goals.filter((x) => x.list_id === list?.id).length;
  async function save() {
    const v = name.trim();
    if (!v) return;
    if (list) await g.renameList(list.id, v).catch(() => {});
    else await g.addList(year, v).then(onMade).catch(() => {});
    onClose();
  }
  return (
    <Modal title={list ? "Список" : "Новий список"} onClose={onClose} width={440}
      footer={<>{list ? <ConfirmDelete question={n ? `Видалити список і ${n} ${plural(n, "ціль", "цілі", "цілей")}?` : "Видалити список?"} onYes={() => { onClose(); g.removeList(list.id).catch(() => {}); }} /> : null}
        <span className="spacer" /><button type="button" className="btn" onClick={onClose}>Скасувати</button>
        <button type="button" className="btn pri" disabled={!name.trim()} onClick={save}>Зберегти</button></>}>
      <label className="field"><span className="lb">Назва списку</span>
        <input className="input" autoFocus value={name} maxLength={60} placeholder="Подорожі, здоров'я, головне…" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); }} /></label>
    </Modal>
  );
}
