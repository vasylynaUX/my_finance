"use client";

import { useEffect, useId, useRef, useState } from "react";
import { num } from "@/lib/format";
import { parseMoney } from "@/lib/logic";
import { Ui, type UI } from "./icons";

/** Діалог на основі <dialog>: фокус, Escape і затемнення фону дає браузер. */
export function Modal({ title, sub, onClose, children, footer, width = 560 }: {
  title: string;
  sub?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  footer: React.ReactNode;
  width?: number;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} className="modal" style={{ maxWidth: width }} aria-labelledby={id}
      onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="modal-head">
        <div>
          <h2 id={id}>{title}</h2>
          {sub ? <p>{sub}</p> : null}
        </div>
        <button type="button" className="ib" aria-label="Закрити" onClick={onClose}><Ui k="close" size={18} /></button>
      </div>
      <div className="modal-body">{children}</div>
      <div className="modal-foot">{footer}</div>
    </dialog>
  );
}

/** Поле суми: показує «23 000», зберігає при виході з поля або Enter.
 *  nullable — порожнє поле означає «ще не вписано» (факт, отримано); інакше порожнє = 0. */
export function MoneyCell({ value, onSave, label, placeholder = "0", nullable = false, className = "in" }: {
  value: number | null;
  onSave: (v: number | null) => void;
  label: string;
  placeholder?: string;
  nullable?: boolean;
  className?: string;
}) {
  const shown = value == null || (!nullable && value === 0) ? "" : num(value);
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    if (text == null) return;
    let v = parseMoney(text);
    setText(null);
    if (text.trim() && v == null) return;
    if (!nullable && v == null) v = 0;
    if (v !== value && !(v == null && value == null)) onSave(v);
  };
  return (
    <input className={className} aria-label={label} inputMode="decimal" placeholder={placeholder} value={text ?? shown}
      onFocus={(e) => { setText(shown.replace(/\s/g, "")); const el = e.target; requestAnimationFrame(() => el.select()); }}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") { setText(shown); requestAnimationFrame(() => (e.target as HTMLInputElement).blur()); }
      }} />
  );
}

export type MenuItem = { label: string; icon: keyof typeof UI; run: () => void; danger?: boolean } | "sep";

/** Кнопка «⋯» з випадним меню дій. */
export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e instanceof PointerEvent && wrap.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  return (
    <div className="menu-wrap" ref={wrap}>
      <button type="button" className="ib" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Ui k="dots" size={18} />
      </button>
      {open ? (
        <div className="menu" role="menu" aria-label={label}>
          {items.map((it, i) => it === "sep"
            ? <div key={i} className="menu-sep" />
            : (
              <button key={it.label} type="button" role="menuitem" className={it.danger ? "danger" : undefined}
                onClick={() => { setOpen(false); it.run(); }}>
                <Ui k={it.icon} />{it.label}
              </button>
            ))}
        </div>
      ) : null}
    </div>
  );
}

/** Підтвердження в підвалі діалогу замість окремого вікна. */
export function ConfirmDelete({ question, onYes, busy, label = "Видалити" }: { question: string; onYes: () => void; busy?: boolean; label?: string }) {
  const [ask, setAsk] = useState(false);
  return ask ? (
    <span className="confirm">{question}
      <button type="button" className="btn danger" disabled={busy} onClick={onYes}>Так, видалити</button>
      <button type="button" className="btn" onClick={() => setAsk(false)}>Ні</button>
    </span>
  ) : <button type="button" className="btn danger" onClick={() => setAsk(true)}><Ui k="trash" />{label}</button>;
}

export function Chip({ children, color, bg }: { children: React.ReactNode; color: string; bg?: string }) {
  return <span className="chip" style={{ color, background: bg ?? `${color}22` }}>{children}</span>;
}
