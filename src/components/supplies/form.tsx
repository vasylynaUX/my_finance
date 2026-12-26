"use client";

import { useState } from "react";
import { useBudget } from "@/components/budget";
import { useSupplies } from "@/components/supplies/provider";
import { TagPicker } from "@/components/supplies/tags";
import { iconFor } from "@/components/ui/icons";
import { useKeyboardInset } from "@/components/ui/keyboard";
import { Modal } from "@/components/ui/kit";
import { num } from "@/lib/format";
import { parseMoney } from "@/lib/logic";
import { REMIND_DAYS, supplyIcon, type Supply } from "@/lib/supplies";
import type { Category } from "@/lib/types";

const SHELF = [null, 3, 6, 9, 12, 18, 24];

/** Витрати, у які можна додати покупку: без боргів і видалених. */
export function useBuyCategories() {
  const { groupsSorted, catsOf, debts } = useBudget();
  return groupsSorted
    .map((g) => ({ group: g, cats: catsOf(g.id).filter((c) => g.tag !== "debt" && !debts.some((d) => d.category_id === c.id)) }))
    .filter((x) => x.cats.length);
}

export function CategorySelect({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const list = useBuyCategories();
  return (
    <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Виберу пізніше</option>
      {list.map(({ group, cats }) => (
        <optgroup key={group.id} label={group.name}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
      ))}
    </select>
  );
}

/** Схожа витрата: для корму — «Тварини», для крему — «Догляд за собою». */
function guessCategory(cats: Category[], name: string, tags: string[]): string {
  const icon = supplyIcon(name, tags);
  const want = icon === "paw" ? /твари|собак|кот|кіт|корм/i : icon || /космет|догляд|облич|волос/i.test(tags.join(" ")) ? /догляд|краса|космет/i : null;
  if (!want) return "";
  return (cats.find((c) => want.test(c.name)) ?? cats.find((c) => iconFor(c) === (icon === "paw" ? "paw" : "beauty")))?.id ?? "";
}

const int = (s: string, min: number, max: number) => { const n = Number(s.trim()); return s.trim() && Number.isInteger(n) && n >= min && n <= max ? n : null; };

export type Preset = { name: string; tags: string[] };

/** Нова річ або зміна наявної. */
export function SupplyForm({ supply, preset, onClose }: { supply?: Supply; preset?: Preset; onClose: () => void }) {
  const { today } = useBudget();
  const { states, add, save } = useSupplies();
  const cats = useBuyCategories().flatMap((x) => x.cats);
  const [name, setName] = useState(supply?.name ?? preset?.name ?? "");
  const [tags, setTags] = useState(supply?.tags ?? preset?.tags ?? []);
  const [size, setSize] = useState(supply?.size ?? "");
  const [price, setPrice] = useState(supply?.price != null ? num(supply.price) : "");
  const [opened, setOpened] = useState(today);
  const [spares, setSpares] = useState(String(supply?.spares ?? 0));
  const [shelf, setShelf] = useState<number | null>(supply?.shelf_months ?? null);
  const [guess, setGuess] = useState(supply?.guess_days ? String(supply.guess_days) : "");
  const [remind, setRemind] = useState(String(supply?.remind_days ?? REMIND_DAYS));
  // Поки витрату не вибрали самі, пропонуємо схожу за назвою.
  const [cat, setCat] = useState<string | null>(supply ? supply.category_id ?? "" : null);
  const [busy, setBusy] = useState(false);
  useKeyboardInset();

  const catId = cat ?? guessCategory(cats, name, tags);
  const priceV = parseMoney(price);
  const sparesV = spares.trim() ? int(spares, 0, 99) : 0;
  const guessV = guess.trim() ? int(guess, 1, 3650) : null;
  const remindV = remind.trim() ? int(remind, 0, 90) : REMIND_DAYS;
  const bad = {
    price: !!price.trim() && priceV == null,
    spares: sparesV == null,
    guess: !!guess.trim() && guessV == null,
    remind: remindV == null,
    opened: !!opened && opened > today,
  };
  const valid = !!name.trim() && !Object.values(bad).some(Boolean);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    const row = {
      name: name.trim(), size: size.trim(), price: priceV, tags, shelf_months: shelf, guess_days: guessV,
      spares: sparesV!, remind_days: remindV!, category_id: cats.some((c) => c.id === catId) ? catId : null,
    };
    try {
      if (supply) await save(supply.id, row);
      else await add({ ...row, paused: false, hint: null }, opened ? { label: "", opened_on: opened, finished_on: null, price: priceV } : null);
      onClose();
    } catch { setBusy(false); }
  }

  const err = (on: boolean, text: string) => (on ? <span className="sp-err" role="alert">{text}</span> : null);
  return (
    <Modal title={supply ? "Змінити річ" : "Нова річ"} sub="Обов’язкова лише назва, решту можна дописати потім" className="sheet" onClose={onClose}
      footer={<>
        <button type="submit" form="sp-form" className="btn pri" disabled={busy || !valid}>Зберегти</button>
        <button type="button" className="btn" onClick={onClose}>Скасувати</button>
      </>}>
      <form id="sp-form" className="sp-form" onSubmit={submit}>
        <div className="field">
          <label className="lb" htmlFor="sp-name">Що це</label>
          <input id="sp-name" className="input" value={name} maxLength={80} autoFocus={!supply && !preset} placeholder="Наприклад, корм для собаки" onChange={(e) => setName(e.target.value)} />
        </div>
        <TagPicker states={states} tags={tags} onChange={setTags} />
        <div className="two">
          <div className="field">
            <label className="lb" htmlFor="sp-size">Об’єм або вага</label>
            <input id="sp-size" className="input" value={size} maxLength={40} placeholder="50 мл" onChange={(e) => setSize(e.target.value)} />
          </div>
          <div className="field">
            <label className="lb" htmlFor="sp-price">Ціна, ₴</label>
            <input id="sp-price" className="input" inputMode="decimal" value={price} aria-invalid={bad.price} placeholder="0" onChange={(e) => setPrice(e.target.value)} />
            {err(bad.price, "Впишіть число")}
          </div>
          {supply ? null : (
            <div className="field">
              <label className="lb" htmlFor="sp-opened">Коли відкрито</label>
              <input id="sp-opened" type="date" className="input" value={opened} max={today} aria-invalid={bad.opened} onChange={(e) => setOpened(e.target.value)} />
              {err(bad.opened, "Ця дата ще не настала")}
              {opened ? null : <span className="lb">Ще не відкрито</span>}
            </div>
          )}
          <div className="field">
            <label className="lb" htmlFor="sp-spares">Запасних удома, шт.</label>
            <input id="sp-spares" className="input" inputMode="numeric" value={spares} aria-invalid={bad.spares} onChange={(e) => setSpares(e.target.value)} />
            {err(bad.spares, "Від 0 до 99")}
          </div>
        </div>
        <fieldset className="field">
          <legend className="lb">Строк після відкриття</legend>
          <div className="sp-tags">
            {SHELF.map((m) => <button key={m ?? 0} type="button" className="sp-pill" aria-pressed={shelf === m} onClick={() => setShelf(m)}>{m ? `${m} міс.` : "Немає"}</button>)}
          </div>
          <span className="lb" style={{ marginTop: 8 }}>Шукайте на упаковці значок відкритої баночки, наприклад 6M.</span>
        </fieldset>
        <div className="two">
          <div className="field">
            <label className="lb" htmlFor="sp-guess">Приблизно вистачає, днів</label>
            <input id="sp-guess" className="input" inputMode="numeric" value={guess} aria-invalid={bad.guess} placeholder="наприклад, 60" onChange={(e) => setGuess(e.target.value)} />
            {err(bad.guess, "Ціле число днів")}
          </div>
          <div className="field">
            <label className="lb" htmlFor="sp-remind">Підказати завчасно, днів</label>
            <input id="sp-remind" className="input" inputMode="numeric" value={remind} aria-invalid={bad.remind} onChange={(e) => setRemind(e.target.value)} />
            {err(bad.remind, "Від 0 до 90")}
          </div>
        </div>
        <div className="field">
          <label className="lb" htmlFor="sp-cat">Витрата в «Плані», куди додавати покупку</label>
          <CategorySelect id="sp-cat" value={catId} onChange={setCat} />
        </div>
      </form>
    </Modal>
  );
}
