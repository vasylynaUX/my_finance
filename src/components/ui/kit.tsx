"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { num } from "@/lib/format";
import { parseMoney } from "@/lib/logic";
import { Ui, type UI } from "./icons";

/** Діалог на основі <dialog>: фокус, Escape і затемнення фону дає браузер. */
export function Modal({ title, sub, onClose, children, footer, width = 560, className = "" }: {
  title: string;
  sub?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  footer: React.ReactNode;
  width?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} className={`modal ${className}`.trim()} style={{ maxWidth: width }} aria-labelledby={id}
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

/** Кнопка «⋯» з випадним меню дій. Меню малюється поверх сторінки, тож його не обрізають таблиці з прокруткою. */
export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const open = pos !== null;

  function place() {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const w = 250;
    const h = menu.current?.offsetHeight ?? 44 * items.length;
    const below = r.bottom + 4 + h <= window.innerHeight - 8;
    setPos({
      top: below ? r.bottom + 4 : Math.max(8, r.top - 4 - h),
      left: Math.min(Math.max(8, r.right - w), window.innerWidth - w - 8),
    });
  }

  useEffect(() => {
    if (!open) return;
    // Друге вимірювання — вже з реальною висотою меню.
    place();
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e instanceof PointerEvent && (menu.current?.contains(e.target as Node) || btn.current?.contains(e.target as Node))) return;
      setPos(null);
      if (e instanceof KeyboardEvent) btn.current?.focus();
    };
    // Під час прокрутки меню їде разом із кнопкою; зникла кнопка з екрана — меню закривається.
    const away = () => {
      const r = btn.current?.getBoundingClientRect();
      if (!r || r.bottom < 0 || r.top > window.innerHeight) setPos(null);
      else place();
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    window.addEventListener("scroll", away, true);
    window.addEventListener("resize", away);
    menu.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
      window.removeEventListener("scroll", away, true);
      window.removeEventListener("resize", away);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <>
      <button ref={btn} type="button" className="ib" aria-label={label} aria-haspopup="menu" aria-expanded={open}
        onClick={() => (open ? setPos(null) : place())}>
        <Ui k="dots" size={18} />
      </button>
      {open ? createPortal(
        <div ref={menu} className="menu" role="menu" aria-label={label} style={{ position: "fixed", top: pos.top, left: pos.left, right: "auto" }}>
          {items.map((it, i) => it === "sep"
            ? <div key={i} className="menu-sep" />
            : (
              <button key={it.label} type="button" role="menuitem" className={it.danger ? "danger" : undefined}
                onClick={() => { setPos(null); it.run(); }}>
                <Ui k={it.icon} />{it.label}
              </button>
            ))}
        </div>,
        document.querySelector("dialog[open]") ?? document.body,
      ) : null}
    </>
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
