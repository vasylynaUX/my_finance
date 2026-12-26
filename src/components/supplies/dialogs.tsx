"use client";

import { useState } from "react";
import { useBudget } from "@/components/budget";
import { useSupplies, type AfterFinish } from "@/components/supplies/provider";
import { Ui } from "@/components/ui/icons";
import { useKeyboardInset } from "@/components/ui/keyboard";
import { ConfirmDelete, Modal } from "@/components/ui/kit";
import { money, num } from "@/lib/format";
import { parseMoney } from "@/lib/logic";
import { addDays } from "@/lib/period";
import { averagePerDay, days, dayText, packDays, trend, type Pack, type SupplyState } from "@/lib/supplies";

const minIso = (a: string, b: string) => (a < b ? a : b);
const title = (s: SupplyState) => [s.supply.name, s.supply.size].filter(Boolean).join(", ");

/** Річ закінчилась: коли, на скільки вистачило і що далі. */
export function FinishDialog({ state: live, onClose }: { state: SupplyState; onClose: () => void }) {
  // Запам'ятовуємо річ, якою вона була: під час збереження упаковка вже закрита, а діалог має дочекатися нової.
  const [state] = useState(live);
  const { today } = useBudget();
  const { finish } = useSupplies();
  const { supply, open, usual } = state;
  const [id, setId] = useState(open[0].pack.id);
  const [when, setWhen] = useState<"today" | "yesterday" | "other">("today");
  const [date, setDate] = useState(today);
  const [after, setAfter] = useState<AfterFinish>("open");
  const [busy, setBusy] = useState(false);

  const pack = (open.find((o) => o.pack.id === id) ?? open[0]).pack;
  const yesterday = addDays(today, -1);
  const on = when === "today" ? today : when === "yesterday" ? yesterday : date;
  const valid = !!on && on >= pack.opened_on && on <= today;
  const lasted = valid ? packDays(pack, on) : 0;
  const diff = usual ? lasted - usual : 0;
  const next = valid ? minIso(addDays(on, 1), today) : today;

  const nextText = [next === today ? "від сьогодні" : `від ${dayText(next, today)}`, supply.spares ? "беремо із запасних" : supply.price != null ? money(supply.price) : ""].filter(Boolean).join(", ");
  const choices: [AfterFinish, string, string][] = [
    ["open", supply.spares ? "Відкрити запасну" : "Відкрити нову", nextText],
    ["remind", "Нової ще немає", supply.spares ? "запасна лишається, відкрию пізніше" : "нагадати в «Плані»"],
    ["pause", "Поки не купуватиму", "без підказок"],
  ];
  return (
    <Modal title="Закінчилось" sub={title(state)} width={460} className="sheet" onClose={onClose}
      footer={<button type="button" className="btn pri fn-save" disabled={!valid || busy}
        onClick={() => { setBusy(true); finish(pack.id, on, after, next).then(onClose, () => setBusy(false)); }}>Зберегти</button>}>
      {open.length > 1 ? (
        <fieldset className="field">
          <legend className="lb">Яка упаковка</legend>
          <div className="sp-choices">
            {open.map((o) => (
              <label key={o.pack.id}><input type="radio" name="sp-pack" checked={pack.id === o.pack.id} onChange={() => setId(o.pack.id)} />
                <span><b>{o.pack.label || "Без назви"}</b><small>відкрито {dayText(o.pack.opened_on, today)}</small></span></label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <fieldset className="field">
        <legend className="lb">Коли закінчилось</legend>
        <div className="seg dark sp-when" role="group">
          <button type="button" aria-pressed={when === "today"} onClick={() => setWhen("today")}>Сьогодні</button>
          <button type="button" aria-pressed={when === "yesterday"} disabled={yesterday < pack.opened_on} onClick={() => setWhen("yesterday")}>Вчора</button>
          <button type="button" aria-pressed={when === "other"} onClick={() => setWhen("other")}>Інша дата</button>
        </div>
        {when === "other" ? <input type="date" className="input" style={{ marginTop: 8 }} aria-label="Останній день" min={pack.opened_on} max={today} value={date} onChange={(e) => setDate(e.target.value)} /> : null}
      </fieldset>
      <div className="stat" role="status">
        {valid ? <>
          <span className="lb">Вистачило на</span><b className="sp-big">{days(lasted)}</b>
          {state.known && usual ? <span className={diff < 0 ? "sp-amber" : diff > 0 ? "ok-t" : "lb"}>
            {diff ? `на ${days(Math.abs(diff))} ${diff < 0 ? "менше" : "більше"}, ніж зазвичай` : "як зазвичай"}</span> : null}
        </> : <span className="sp-err">Дата має бути між {dayText(pack.opened_on, today)} і сьогодні</span>}
      </div>
      <fieldset className="field">
        <legend className="lb">Що далі</legend>
        <div className="sp-choices">
          {choices.map(([k, t, d]) => (
            <label key={k}><input type="radio" name="sp-after" checked={after === k} onChange={() => setAfter(k)} /><span><b>{t}</b><small>{d}</small></span></label>
          ))}
        </div>
      </fieldset>
    </Modal>
  );
}

/** Нова упаковка речі або виправлення наявної. */
export function PackDialog({ state, pack, onClose }: { state: SupplyState; pack?: Pack; onClose: () => void }) {
  const { today } = useBudget();
  const { openPack, savePack, removePack } = useSupplies();
  const [label, setLabel] = useState(pack?.label ?? "");
  const [opened, setOpened] = useState(pack?.opened_on ?? today);
  const [finished, setFinished] = useState(pack?.finished_on ?? "");
  const [price, setPrice] = useState(() => { const p = pack ? pack.price : state.supply.price; return p != null ? num(p) : ""; });
  const [busy, setBusy] = useState(false);
  useKeyboardInset();

  const priceV = parseMoney(price);
  const badPrice = !!price.trim() && priceV == null;
  const badOpened = !opened || opened > today;
  const badFinished = !!finished && (finished < opened || finished > today);
  const valid = !badPrice && !badOpened && !badFinished;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    const row = { label: label.trim(), opened_on: opened, price: priceV };
    try {
      if (pack) await savePack(pack.id, { ...row, finished_on: finished || null });
      else await openPack(state.supply.id, row);
      onClose();
    } catch { setBusy(false); }
  }
  return (
    <Modal title={pack ? "Упаковка" : state.open.length ? "Відкрити ще одну" : "Відкрити нову"} sub={title(state)} width={460} className="sheet" onClose={onClose}
      footer={<>
        {pack ? <ConfirmDelete question="Видалити упаковку?" busy={busy} onYes={() => { setBusy(true); removePack(pack.id).then(onClose, () => setBusy(false)); }} /> : null}
        <button type="submit" form="sp-pack" className="btn pri sp-grow" disabled={!valid || busy}>Зберегти</button>
      </>}>
      <form id="sp-pack" className="sp-form" onSubmit={submit}>
        {!pack && state.supply.spares ? <p className="lb" style={{ margin: 0 }}>Запасних удома: {state.supply.spares}. Візьмемо одну з них.</p> : null}
        <div className="two">
          <div className="field">
            <label className="lb" htmlFor="pk-opened">Коли відкрито</label>
            <input id="pk-opened" type="date" className="input" required max={today} value={opened} aria-invalid={badOpened} onChange={(e) => setOpened(e.target.value)} />
            {badOpened ? <span className="sp-err" role="alert">{opened ? "Ця дата ще не настала" : "Вкажіть дату"}</span> : null}
          </div>
          {pack ? (
            <div className="field">
              <label className="lb" htmlFor="pk-finished">Коли закінчилось</label>
              <input id="pk-finished" type="date" className="input" min={opened} max={today} value={finished} aria-invalid={badFinished} onChange={(e) => setFinished(e.target.value)} />
              {badFinished ? <span className="sp-err" role="alert">Між датою відкриття і сьогодні</span> : finished ? null : <span className="lb">Ще користуюся</span>}
            </div>
          ) : null}
          <div className="field">
            <label className="lb" htmlFor="pk-price">Ціна, ₴</label>
            <input id="pk-price" className="input" inputMode="decimal" value={price} placeholder="0" aria-invalid={badPrice} onChange={(e) => setPrice(e.target.value)} />
            {badPrice ? <span className="sp-err" role="alert">Впишіть число</span> : null}
          </div>
        </div>
        <div className="field">
          <label className="lb" htmlFor="pk-label">Смак або вид · необов’язково</label>
          <input id="pk-label" className="input" maxLength={40} value={label} placeholder="Наприклад, лосось" onChange={(e) => setLabel(e.target.value)} />
        </div>
      </form>
    </Modal>
  );
}

/** Картка речі: прогноз, ціна за день і історія упаковок. */
export function ItemDialog({ state, onClose, onFinish, onOpen, onEdit, onPack }: {
  state: SupplyState; onClose: () => void; onFinish: () => void; onOpen: () => void; onEdit: () => void; onPack: (p: Pack) => void;
}) {
  const { today } = useBudget();
  const { supply, open, done, usual, known, end, left } = state;
  const perDay = averagePerDay(state);
  const tr = trend(state);
  const rows = [...open.map((o) => ({ pack: o.pack, n: o.day, now: true })).reverse(), ...done.map((p) => ({ pack: p, n: packDays(p, p.finished_on!), now: false }))];
  const max = Math.max(1, usual ?? 0, ...rows.map((r) => r.n));
  const overdue = end && end < today;
  return (
    <Modal title={supply.name} sub={[supply.size, ...supply.tags].filter(Boolean).join(" · ") || undefined} width={720} className="sheet sp-item" onClose={onClose}
      footer={<>
        {open.length ? <button type="button" className="btn pri" onClick={onFinish}><Ui k="check" />Закінчилось</button> : null}
        <button type="button" className={open.length ? "btn" : "btn pri"} onClick={onOpen}><Ui k="plus" />{open.length ? "Відкрити ще одну" : "Відкрити нову"}</button>
        <button type="button" className="btn" onClick={onEdit}><Ui k="pen" />Змінити</button>
      </>}>
      <div className="sp-stats">
        <div className="stat"><span className="lb">Вистачить до</span><b>{end ? dayText(end, today) : "—"}</b>
          <span className="lb">{!open.length ? "зараз не відкрито" : left == null ? "прогнозу ще немає" : overdue ? "мало вже закінчитись" : left === 0 ? "закінчиться сьогодні" : `лишилось ${days(left)}`}</span></div>
        <div className="stat"><span className="lb">Зазвичай вистачає</span><b>{usual ? days(usual) : "—"}</b>
          <span className="lb">{known ? (done.length === 1 ? "за 1 упаковкою" : `за ${Math.min(done.length, 5)} упаковками`) : usual ? "за вашим припущенням" : "дізнаємось після першої"}</span></div>
        <div className="stat"><span className="lb">Ціна за день</span><b>{perDay != null ? money(perDay) : "—"}</b>
          <span className="lb">{perDay == null ? "потрібні ціна і строк" : done.some((p) => p.price != null) ? "у середньому" : "за прогнозом"}</span></div>
      </div>
      {tr ? <div className={tr.faster ? "sp-note" : "sp-note good"} role="note">
        {tr.faster ? "Почало закінчуватися швидше: " : "Стало вистачати на довше: "}{tr.days.slice(0, -1).join(", ")}, а потім {days(tr.days.at(-1)!)}.
        {tr.faster ? " Якщо так триватиме, купити варто раніше." : ""}
      </div> : null}
      <section className="sp-hist" aria-label="Історія">
        <h3>Історія</h3>
        {rows.length ? <ul>
          {rows.map(({ pack: p, n, now }) => (
            <li key={p.id}><button type="button" aria-label={`Змінити упаковку від ${dayText(p.opened_on, today)}`} onClick={() => onPack(p)}>
              <span className="h-when">{dayText(p.opened_on, today)} – {now ? "зараз" : dayText(p.finished_on!, today)}{p.label ? <small>{p.label}</small> : null}</span>
              <span className="h-days">{now ? `${n}-й день` : days(n)}<span className="sp-bar"><i className={now ? "now" : ""} style={{ width: `${Math.max(2, Math.min(100, (n / max) * 100))}%` }} /></span></span>
              <span className="h-price">{p.price != null ? money(p.price) : "—"}<small>{p.price != null && !now ? `${money(p.price / n)} за день` : ""}</small></span>
              <Ui k="pen" />
            </button></li>
          ))}
        </ul> : <p className="empty">Ще нічого не відкривали.</p>}
        {rows.length ? <p className="lb">Дати й ціну кожної упаковки можна виправити: натисніть на рядок.</p> : null}
      </section>
    </Modal>
  );
}
