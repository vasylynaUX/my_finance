"use client";

import { useEffect, useId, useRef } from "react";
import { Ui } from "./icons";

/** Діалог на основі <dialog>: фокус, Escape і затемнення фону дає браузер. */
export function Modal({ title, sub, onClose, children, footer, wide }: {
  title: string;
  sub?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  footer: React.ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} className={`pl-modal${wide ? " wide" : ""}`} aria-labelledby={id}
      onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="pl-modal-head">
        <div>
          <h2 id={id}>{title}</h2>
          {sub ? <p>{sub}</p> : null}
        </div>
        <button type="button" className="pl-ib" aria-label="Закрити" onClick={onClose}><Ui k="close" size={18} /></button>
      </div>
      <div className="pl-modal-body">{children}</div>
      <div className="pl-modal-foot">{footer}</div>
    </dialog>
  );
}
