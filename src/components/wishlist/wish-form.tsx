"use client";

import { useRef, useState } from "react";
import { Thumb } from "@/components/wishlist/ui";
import { useWishes } from "@/components/wishlist/provider";
import { Ui } from "@/components/ui/icons";
import { ConfirmDelete, Modal } from "@/components/ui/kit";
import { parseMoney } from "@/lib/logic";
import type { LinkPreview } from "@/lib/link-preview";
import { CURRENCIES, hiddenBySurprise, normalizeUrl, WISH_PRIORITIES, type Currency, type Wish, type WishPriority } from "@/lib/wishlist";

type Fetch = { state: "idle" } | { state: "loading" } | { state: "ok"; got: string[] } | { state: "fail"; msg: string };

/** Нове бажання або редагування. Посилання першим: назва, фото й ціна підтягуються з сайту. */
export function WishForm({ wish, preset, onClose }: { wish: Wish | null; preset?: string; onClose: () => void }) {
  const w = useWishes();
  const groups = [...w.groups].sort((a, b) => a.sort - b.sort);
  const [url, setUrl] = useState(wish?.url ?? "");
  const [title, setTitle] = useState(wish?.title ?? "");
  const [image, setImage] = useState(wish?.image_url ?? "");
  const [priceText, setPriceText] = useState(wish?.price != null ? String(wish.price) : "");
  const [currency, setCurrency] = useState<Currency>(wish?.currency ?? "UAH");
  const [description, setDescription] = useState(wish?.description ?? "");
  const [notes, setNotes] = useState(wish?.notes ?? "");
  const [priority, setPriority] = useState<WishPriority>(wish?.priority ?? "medium");
  const [picked, setPicked] = useState<string[]>(() =>
    wish ? w.links.filter((l) => l.wish_id === wish.id).map((l) => l.group_id) : [preset ?? groups[0]?.id].filter(Boolean) as string[]);
  const [received, setReceived] = useState(!!wish?.received_at);
  const [fetchSt, setFetchSt] = useState<Fetch>({ state: "idle" });
  const [busy, setBusy] = useState(false);
  const [upBusy, setUpBusy] = useState(false);
  const lastFetched = useRef(wish?.url ?? "");
  const file = useRef<HTMLInputElement>(null);

  const priceVal = parseMoney(priceText);
  const priceBad = priceText.trim() !== "" && priceVal == null;
  const urlNorm = normalizeUrl(url);
  const urlBad = url.trim() !== "" && !urlNorm;
  const canSave = !!title.trim() && picked.length > 0 && !priceBad && !urlBad && !busy && !upBusy;

  /** force — «Оновити з сайту»: перезаписує поля; інакше заповнює лише порожні. */
  async function pull(force: boolean, raw = url) {
    const target = normalizeUrl(raw);
    if (!target) return;
    lastFetched.current = raw;
    setFetchSt({ state: "loading" });
    try {
      const r = await fetch(`/api/link-preview?url=${encodeURIComponent(target)}`);
      const data = (await r.json().catch(() => ({ error: "Не вдалося відкрити сторінку" }))) as LinkPreview & { error?: string };
      if (!r.ok || data.error) { setFetchSt({ state: "fail", msg: data.error ?? "Не вдалося відкрити сторінку" }); return; }
      const got: string[] = [];
      if (data.title && (force || !title.trim())) { setTitle(data.title); got.push("назву"); }
      if (data.image && (force || !image)) { setImage(data.image); got.push("фото"); }
      if (data.price != null && (force || !priceText.trim())) {
        setPriceText(String(data.price));
        if (data.currency) setCurrency(data.currency);
        got.push("ціну");
      }
      setFetchSt(got.length ? { state: "ok", got } : { state: "fail", msg: data.title || data.image || data.price != null ? "Поля вже заповнені" : "Сайт не віддав назву, фото чи ціну — впиши вручну" });
    } catch {
      setFetchSt({ state: "fail", msg: "Не вдалося відкрити сторінку — впиши вручну" });
    }
  }

  async function upload(f: File | undefined) {
    if (!f) return;
    setUpBusy(true);
    try { setImage(await w.uploadImage(f)); } catch (e) { setFetchSt({ state: "fail", msg: `Фото не завантажено: ${(e as Error).message}` }); }
    finally { setUpBusy(false); if (file.current) file.current.value = ""; }
  }

  async function save() {
    if (!canSave) return;
    setBusy(true);
    try {
      const saved = await w.saveWish(wish?.id ?? null, {
        title: title.trim(), url: urlNorm, image_url: image, price: priceVal, currency,
        description: description.trim(), notes: notes.trim(), priority,
      }, picked);
      if (wish && received !== !!wish.received_at) await w.setReceived(saved.id, received);
      onClose();
    } catch { setBusy(false); }
  }

  const surprise = wish ? hiddenBySurprise(wish.id, w.links, w.groups) : false;
  const toggleGroup = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const got = fetchSt.state === "ok" ? fetchSt.got.join(", ").replace(/, ([^,]*)$/, " й $1") : "";

  return (
    <Modal title={wish ? "Бажання" : "Нове бажання"} onClose={onClose} width={600}
      footer={<>
        {wish ? <ConfirmDelete question={surprise ? "На це бажання можуть бути плани. Видалити?" : "Видалити бажання?"} busy={busy}
          onYes={() => { setBusy(true); w.removeWish(wish.id).then(onClose, () => setBusy(false)); }} /> : null}
        <span className="spacer" />
        <button type="button" className="btn" onClick={onClose}>Скасувати</button>
        <button type="button" className="btn pri" disabled={!canSave} onClick={save}>Зберегти</button>
      </>}>
      <div className="field">
        <label className="lb" htmlFor="wl-url">Посилання на товар</label>
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <input id="wl-url" className="input" inputMode="url" placeholder="https://…" value={url} aria-invalid={urlBad}
            onChange={(e) => setUrl(e.target.value)}
            onBlur={() => { if (urlNorm && url !== lastFetched.current) pull(false); }}
            onPaste={(e) => { const t = e.clipboardData.getData("text").trim(); if (normalizeUrl(t)) { e.preventDefault(); setUrl(t); pull(false, t); } }} />
          {urlNorm ? <button type="button" className="btn" onClick={() => pull(true)} disabled={fetchSt.state === "loading"}><Ui k="refresh" />{fetchSt.state === "loading" ? "Шукаю…" : "Оновити з сайту"}</button> : null}
        </div>
        <span className="lb" role="status" aria-live="polite">
          {urlBad ? <span className="bad-t">Перевір посилання</span>
            : fetchSt.state === "loading" ? "Підтягую назву, фото й ціну…"
            : fetchSt.state === "ok" ? <span className="ok-t"><Ui k="check" size={13} /> Підтягнуто {got}</span>
            : fetchSt.state === "fail" ? fetchSt.msg
            : "Встав посилання — назва, фото й ціна підтягнуться самі. Без посилання заповни вручну."}
        </span>
      </div>

      <div className="row" style={{ flexWrap: "nowrap", gap: 16 }}>
        <Thumb src={image} size={88} />
        <div className="row" style={{ gap: 8 }}>
          <input ref={file} type="file" accept="image/*" className="sr" id="wl-photo" aria-label="Завантажити фото" onChange={(e) => upload(e.target.files?.[0])} />
          <button type="button" className="btn small" disabled={upBusy} onClick={() => file.current?.click()}><Ui k="upload" size={14} />{upBusy ? "Завантажую…" : image ? "Замінити фото" : "Завантажити фото"}</button>
          {image ? <button type="button" className="btn small" onClick={() => setImage("")}>Прибрати фото</button> : null}
        </div>
      </div>

      <label className="field">
        <span className="lb">Назва</span>
        <input className="input" value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} />
      </label>

      <div className="wl-price">
        <label className="field">
          <span className="lb">Ціна</span>
          <input className="input" inputMode="decimal" value={priceText} placeholder="Необов'язково" aria-invalid={priceBad} onChange={(e) => setPriceText(e.target.value)} />
        </label>
        <label className="field">
          <span className="lb">Валюта</span>
          <select className="input" value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
            {CURRENCIES.map((c) => <option key={c.key} value={c.key}>{c.sign} {c.key}</option>)}
          </select>
        </label>
      </div>

      <label className="field">
        <span className="lb">Опис</span>
        <textarea className="input wl-ta" rows={2} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Що це за річ" />
      </label>
      <label className="field">
        <span className="lb">Мої побажання</span>
        <textarea className="input wl-ta" rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Розмір, колір, модель…" />
      </label>

      <fieldset className="field">
        <legend className="lb">Пріоритет</legend>
        <div className="seg dark grid3" role="radiogroup" aria-label="Пріоритет">
          {WISH_PRIORITIES.map((p) => (
            <button key={p.key} type="button" role="radio" aria-checked={priority === p.key} onClick={() => setPriority(p.key)}>{p.label}</button>
          ))}
        </div>
      </fieldset>

      <fieldset className="field">
        <legend className="lb">Показувати в групах</legend>
        <div className="row" style={{ gap: 8 }}>
          {groups.map((g) => (
            <button key={g.id} type="button" className="wl-pill" aria-pressed={picked.includes(g.id)} onClick={() => toggleGroup(g.id)}>
              {picked.includes(g.id) ? <Ui k="check" size={12} stroke={3} /> : null}{g.name}
            </button>
          ))}
        </div>
        {!picked.length ? <span className="lb bad-t">Обери хоча б одну групу</span> : null}
      </fieldset>

      {wish ? (
        <label className="toggle">
          <input type="checkbox" className="ck" checked={received} onChange={(e) => setReceived(e.target.checked)} />
          <span>Отримано<br /><span className="lb">Подарунок уже в тебе. Гості його більше не бачать.</span></span>
        </label>
      ) : null}
    </Modal>
  );
}
