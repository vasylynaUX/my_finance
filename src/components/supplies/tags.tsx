"use client";

import { useEffect, useRef, useState } from "react";
import { Ui } from "@/components/ui/icons";
import { Modal } from "@/components/ui/kit";
import { MAX_TAGS, sameTag, usedTags } from "@/lib/finds";
import { matchTags, things, type SupplyState } from "@/lib/supplies";

/** Вибраний тег із хрестиком. */
export function TagChip({ tag, onRemove }: { tag: string; onRemove: () => void }) {
  return (
    <button type="button" className="sp-tag" aria-label={`Прибрати тег ${tag}`} onClick={onRemove}>
      <span>{tag}</span><Ui k="close" size={16} />
    </button>
  );
}

/** Теги речі: вибрані й кнопка «Додати тег», що відкриває список наявних і створення нового. */
export function TagPicker({ states, tags, onChange }: { states: SupplyState[]; tags: string[]; onChange: (t: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) { setOpen(false); setQ(""); } };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const known = usedTags(states.map((s) => s.supply));
  const text = q.trim().replace(/\s+/g, " ").slice(0, 30);
  const options = known.filter((t) => !tags.some((x) => sameTag(x, t.tag)) && t.tag.toLocaleLowerCase("uk").includes(text.toLocaleLowerCase("uk")));
  const canCreate = !!text && ![...known.map((t) => t.tag), ...tags].some((t) => sameTag(t, text));
  const close = () => { setOpen(false); setQ(""); btn.current?.focus(); };
  const add = (t: string) => { onChange([...tags, t]); close(); };

  return (
    <div className="field sp-tagfield">
      <span className="lb" id="sp-tags-lb">Теги · можна кілька</span>
      <div className="sp-tags" role="group" aria-labelledby="sp-tags-lb">
        {tags.map((t) => <TagChip key={t} tag={t} onRemove={() => onChange(tags.filter((x) => x !== t))} />)}
        {tags.length < MAX_TAGS ? (
          <button ref={btn} type="button" className="sp-addtag" aria-haspopup="dialog" aria-expanded={open} onClick={() => { setOpen(!open); setQ(""); }}>
            <Ui k="plus" />Додати тег
          </button>
        ) : null}
      </div>
      {open ? (
        <div ref={box} className="sp-pop" role="dialog" aria-label="Додати тег"
          onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } }}>
          <input className="input" aria-label="Знайти або створити тег" placeholder="Знайти або створити тег" autoFocus maxLength={30} value={q} enterKeyHint="done"
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              const same = options.find((t) => sameTag(t.tag, text));
              if (same) add(same.tag); else if (canCreate) add(text); else if (text && options.length === 1) add(options[0].tag);
            }} />
          <div className="sp-pop-list">
            {options.map((t) => <button key={t.tag} type="button" onClick={() => add(t.tag)}><span>{t.tag}</span><small>{things(t.n)}</small></button>)}
            {canCreate ? <button type="button" className="new" onClick={() => add(text)}><Ui k="plus" /><span>Створити тег «{text}»</span></button> : null}
            {!options.length && !canCreate ? <p>{text ? "Цей тег уже вибрано." : "Впишіть назву, щоб створити новий тег."}</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Модалка з усіма тегами. Вибір діє одразу. */
export function TagFilter({ states, picked, onChange, onClose }: { states: SupplyState[]; picked: string[]; onChange: (t: string[]) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const all = usedTags(states.map((s) => s.supply));
  const shown = all.filter((t) => t.tag.toLocaleLowerCase("uk").includes(q.trim().toLocaleLowerCase("uk")));
  const n = states.filter((s) => matchTags(s.supply, picked)).length;
  return (
    <Modal title="Фільтр за тегами" sub="Показуємо речі, які мають хоча б один із вибраних тегів" width={480} className="sheet" onClose={onClose}
      footer={<>
        <button type="button" className="btn pri sp-grow" onClick={onClose}>Показати {things(n)}</button>
        <button type="button" className="btn" disabled={!picked.length} onClick={() => onChange([])}>Скинути</button>
      </>}>
      {all.length ? <>
        <label className="search"><Ui k="search" size={18} /><input aria-label="Знайти тег" placeholder="Знайти тег" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <div className="sp-opts" role="group" aria-label="Теги">
          {shown.map((t) => (
            <label key={t.tag}>
              <input type="checkbox" className="sel" checked={picked.includes(t.tag)}
                onChange={(e) => onChange(e.target.checked ? all.map((x) => x.tag).filter((x) => x === t.tag || picked.includes(x)) : picked.filter((x) => x !== t.tag))} />
              <span>{t.tag}</span><small>{things(t.n)}</small>
            </label>
          ))}
          {!shown.length ? <p className="empty">Такого тегу немає.</p> : null}
        </div>
      </> : <p className="empty">Тегів ще немає. Додайте їх у формі речі, і вони з’являться тут.</p>}
    </Modal>
  );
}
