"use client";

import { useRef, useState } from "react";
import { useGoals } from "@/components/goals/provider";
import { Ui } from "@/components/ui/icons";
import { Modal } from "@/components/ui/kit";
import { sortByOrder, type CardStyle, type MoodItem } from "@/lib/goals";

const STYLES: { key: CardStyle; label: string }[] = [
  { key: "plain", label: "Спокійна" },
  { key: "accent", label: "Фіолетова" },
  { key: "green", label: "Зелена" },
  { key: "dark", label: "Яскрава" },
];
const SIZES: [1 | 2, 1 | 2][] = [[1, 1], [2, 1], [1, 2], [2, 2]];
const sizeLabel = (m: Pick<MoodItem, "w" | "h">) => (m.w === 1 && m.h === 1 ? "мала" : m.w === 2 && m.h === 2 ? "велика" : m.w === 2 ? "широка" : "висока");

/** Мудборд року: фото й написи колажем. Картки перетягуються, розмір змінюється кнопкою. */
export function Moodboard({ year }: { year: number }) {
  const g = useGoals();
  const items = sortByOrder(g.mood.filter((m) => m.year === year));
  const file = useRef<HTMLInputElement>(null);
  const [edit, setEdit] = useState<MoodItem | "new" | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [filesOver, setFilesOver] = useState(false);
  const [busy, setBusy] = useState(false);

  async function addFiles(list: FileList | File[] | null) {
    const files = Array.from(list ?? []);
    if (!files.length) return;
    setBusy(true);
    try { await g.addPhotos(year, files); } finally { setBusy(false); }
  }
  function move(id: string, to: number) {
    const ids = items.map((m) => m.id).filter((x) => x !== id);
    ids.splice(Math.max(0, Math.min(ids.length, to)), 0, id);
    g.reorderMood(ids).catch(() => {});
  }
  const hasFiles = (e: React.DragEvent) => Array.from(e.dataTransfer.types).includes("Files");

  return (
    <div className="goals-tab"
      onDragOver={(e) => { if (hasFiles(e)) { e.preventDefault(); setFilesOver(true); } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setFilesOver(false); }}
      onDrop={(e) => { if (hasFiles(e)) { e.preventDefault(); setFilesOver(false); addFiles(e.dataTransfer.files); } }}>
      <div className="row">
        <button type="button" className="btn pri" disabled={busy} onClick={() => file.current?.click()}><Ui k="upload" />{busy ? "Завантажую…" : "Додати фото"}</button>
        <input ref={file} type="file" accept="image/*" multiple hidden aria-label="Вибрати фото" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        <button type="button" className="btn" onClick={() => setEdit("new")}><Ui k="rename" />Додати напис</button>
        <span className="spacer" />
        <span className="lb">Перетягуй картки, щоб змінити порядок. Фото можна просто кинути на дошку.</span>
      </div>

      <div className={`mood-grid${filesOver ? " files-over" : ""}`} aria-label="Мудборд">
        {items.map((m, i) => (
          <article key={m.id} data-mood={m.id} draggable
            className={`mood-card ${m.kind === "photo" ? "photo" : `text st-${m.style}`}${dragId === m.id ? " lifted" : ""}${over === m.id && dragId !== m.id ? " drop-target" : ""}`}
            style={{ gridColumn: `span ${m.w}`, gridRow: `span ${m.h}` }}
            onDragStart={(e) => { setDragId(m.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/mood", m.id); }}
            onDragEnd={() => { setDragId(null); setOver(null); }}
            onDragOver={(e) => { if (dragId) { e.preventDefault(); setOver(m.id); } }}
            onDrop={(e) => {
              if (!dragId) return;
              e.preventDefault(); e.stopPropagation();
              if (dragId !== m.id) move(dragId, items.filter((x) => x.id !== dragId).findIndex((x) => x.id === m.id) + (items.findIndex((x) => x.id === dragId) < i ? 1 : 0));
              setDragId(null); setOver(null);
            }}>
            {m.kind === "photo" ? (
              g.urls[m.image_path]
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={g.urls[m.image_path]} alt={m.text || "Фото з мудборду"} draggable={false} />
                : <span className="lb">Фото завантажується…</span>
            ) : null}
            {m.kind === "text" || m.text ? (
              <div className="mood-text">
                {m.kind === "text" && m.label ? <span className="mood-label">{m.label}</span> : null}
                <p>{m.text || "Порожній напис"}</p>
              </div>
            ) : null}
            <div className="mood-tools">
              <button type="button" className="ib small" aria-label="Пересунути раніше" disabled={i === 0} onClick={() => move(m.id, i - 1)}><Ui k="left" /></button>
              <button type="button" className="ib small" aria-label="Пересунути далі" disabled={i === items.length - 1} onClick={() => move(m.id, i + 1)}><Ui k="right" /></button>
              <button type="button" className="ib small" aria-label={`Розмір: ${sizeLabel(m)}. Змінити`} title="Змінити розмір"
                onClick={() => { const k = SIZES.findIndex(([w, h]) => w === m.w && h === m.h); const [w, h] = SIZES[(k + 1) % SIZES.length]; g.updateMood(m.id, { w, h }).catch(() => {}); }}>
                <Ui k="copy" /></button>
              <button type="button" className="ib small" aria-label={m.kind === "photo" ? "Змінити підпис фото" : "Редагувати напис"} onClick={() => setEdit(m)}><Ui k="pen" /></button>
              <button type="button" className="ib small danger" aria-label={m.kind === "photo" ? "Видалити фото" : "Видалити напис"} onClick={() => g.removeMood(m.id).catch(() => {})}><Ui k="trash" /></button>
            </div>
          </article>
        ))}
        <button type="button" className="mood-add" onClick={() => file.current?.click()}>
          <Ui k="plus" size={24} />{items.length ? "Перетягни фото сюди" : "Дошка порожня. Перетягни сюди фото або додай напис"}
        </button>
      </div>
      {edit ? <MoodForm item={edit === "new" ? null : edit} year={year} onClose={() => setEdit(null)} /> : null}
    </div>
  );
}

function MoodForm({ item, year, onClose }: { item: MoodItem | null; year: number; onClose: () => void }) {
  const g = useGoals();
  const photo = item?.kind === "photo";
  const [text, setText] = useState(item?.text ?? "");
  const [label, setLabel] = useState(item?.label ?? "");
  const [style, setStyle] = useState<CardStyle>(item?.style ?? "accent");
  const [busy, setBusy] = useState(false);
  async function save() {
    if (!photo && !text.trim()) return;
    setBusy(true);
    try {
      const row = { text: text.trim(), label: label.trim(), style };
      if (item) await g.updateMood(item.id, photo ? { text: row.text } : row);
      else await g.addText(year, row);
      onClose();
    } catch { setBusy(false); }
  }
  return (
    <Modal title={photo ? "Підпис фото" : item ? "Напис" : "Новий напис"} onClose={onClose} width={480}
      footer={<><span className="spacer" /><button type="button" className="btn" onClick={onClose}>Скасувати</button>
        <button type="button" className="btn pri" disabled={busy || (!photo && !text.trim())} onClick={save}>Зберегти</button></>}>
      {!photo ? (
        <label className="field"><span className="lb">Позначка над написом (необов&apos;язково)</span>
          <input className="input" value={label} maxLength={60} placeholder="Слово року, афірмація, цитата" onChange={(e) => setLabel(e.target.value)} /></label>
      ) : null}
      <label className="field"><span className="lb">{photo ? "Підпис (необов'язково)" : "Текст"}</span>
        <textarea className="input area" value={text} maxLength={300} rows={3} autoFocus placeholder={photo ? "Наприклад, «Японія восени»" : "Маленькі кроки щодня"} onChange={(e) => setText(e.target.value)} /></label>
      {!photo ? (
        <fieldset className="field"><legend className="lb">Колір картки</legend>
          <div className="chips">
            {STYLES.map((s) => (
              <button key={s.key} type="button" aria-pressed={style === s.key} onClick={() => setStyle(s.key)} style={{ "--c": "#7C5CFA" } as React.CSSProperties}>
                <span className={`swatch st-${s.key}`} aria-hidden />{s.label}</button>
            ))}
          </div>
        </fieldset>
      ) : null}
    </Modal>
  );
}
