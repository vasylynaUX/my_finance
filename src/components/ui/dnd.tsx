"use client";

import { useRef, useState } from "react";
import { Ui } from "./icons";

// Перетягування категорій і витрат: мишею, пальцем або стрілками з клавіатури.
// Рядок витрати позначається data-item="id", блок категорії — data-group="id".

export type Drop = { kind: "item"; id: string; before: boolean } | { kind: "group"; id: string; before: boolean } | null;
export type Drag = { kind: "item" | "group"; id: string } | null;

type Order = { groups: string[]; items: { id: string; group_id: string }[] };

/** Новий порядок після перетягування. Повертає null, якщо нічого не змінилось. */
export function applyDrop(order: Order, drag: NonNullable<Drag>, target: Drop): Order | null {
  if (!target) return null;
  if (drag.kind === "group") {
    if (target.kind !== "group" || target.id === drag.id) return null;
    const gs = order.groups.filter((g) => g !== drag.id);
    const i = gs.indexOf(target.id);
    gs.splice(target.before ? i : i + 1, 0, drag.id);
    return gs.join() === order.groups.join() ? null : { ...order, groups: gs };
  }
  const moving = order.items.find((x) => x.id === drag.id);
  if (!moving) return null;
  const list = order.items.filter((x) => x.id !== drag.id);
  let at: number, gid: string;
  if (target.kind === "item") {
    if (target.id === drag.id) return null;
    const i = list.findIndex((x) => x.id === target.id);
    if (i < 0) return null;
    gid = list[i].group_id;
    at = target.before ? i : i + 1;
  } else {
    gid = target.id;
    const last = list.map((x) => x.group_id).lastIndexOf(gid);
    // Блок без витрат: ставимо після витрат попередніх категорій.
    if (last >= 0) at = last + 1;
    else {
      const gi = order.groups.indexOf(gid);
      const before = new Set(order.groups.slice(0, gi));
      at = list.filter((x) => before.has(x.group_id)).length;
    }
  }
  list.splice(at, 0, { id: drag.id, group_id: gid });
  const same = list.length === order.items.length && list.every((x, i) => x.id === order.items[i].id && x.group_id === order.items[i].group_id);
  return same ? null : { ...order, items: list };
}

export function useDnd(order: Order, onChange: (next: Order, drag: NonNullable<Drag>) => void) {
  const [drag, setDrag] = useState<Drag>(null);
  const [drop, setDrop] = useState<Drop>(null);
  const dropRef = useRef<Drop>(null);

  function start(e: React.PointerEvent, kind: "item" | "group", id: string) {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = e.currentTarget as HTMLElement;
    try { el.setPointerCapture(e.pointerId); } catch {}
    const d = { kind, id } as const;
    setDrag(d);
    const move = (ev: PointerEvent) => {
      if (ev.clientY < 70) window.scrollBy(0, -14);
      else if (ev.clientY > window.innerHeight - 70) window.scrollBy(0, 14);
      const under = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
      let next: Drop = null;
      const grp = under?.closest<HTMLElement>("[data-group]");
      if (kind === "item") {
        const row = under?.closest<HTMLElement>("[data-item]");
        if (row) {
          const r = row.getBoundingClientRect();
          next = { kind: "item", id: row.dataset.item!, before: ev.clientY < r.top + r.height / 2 };
        } else if (grp) next = { kind: "group", id: grp.dataset.group!, before: false };
      } else if (grp) {
        const r = grp.getBoundingClientRect();
        next = { kind: "group", id: grp.dataset.group!, before: ev.clientY < r.top + r.height / 2 };
      }
      dropRef.current = next;
      setDrop(next);
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      const next = applyDrop(order, d, dropRef.current);
      if (next) onChange(next, d);
      dropRef.current = null;
      setDrag(null);
      setDrop(null);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  }

  function key(e: React.KeyboardEvent, kind: "item" | "group", id: string) {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const up = e.key === "ArrowUp";
    const d = { kind, id } as const;
    let target: Drop = null;
    if (kind === "group") {
      const i = order.groups.indexOf(id);
      const j = up ? i - 1 : i + 1;
      if (j >= 0 && j < order.groups.length) target = { kind: "group", id: order.groups[j], before: up };
    } else {
      const i = order.items.findIndex((x) => x.id === id);
      const j = up ? i - 1 : i + 1;
      if (j >= 0 && j < order.items.length) target = { kind: "item", id: order.items[j].id, before: up };
    }
    const next = applyDrop(order, d, target);
    if (next) {
      onChange(next, d);
      requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-grip="${id}"]`)?.focus());
    }
  }

  const grip = (kind: "item" | "group", id: string, label: string) => (
    <button type="button" className="grip" data-grip={id}
      aria-label={`Перетягнути: ${label}. Стрілки вгору й вниз змінюють порядок`}
      onPointerDown={(e) => start(e, kind, id)} onKeyDown={(e) => key(e, kind, id)}>
      <Ui k="grip" />
    </button>
  );

  /** Клас рядка чи блоку: піднятий під час перетягування або лінія «сюди стане». */
  const cls = (kind: "item" | "group", id: string) => {
    const c: string[] = [];
    if (drag?.kind === kind && drag.id === id) c.push("lifted");
    if (drop && drop.kind === kind && drop.id === id && !(drag?.kind === kind && drag.id === id)) c.push(drop.before ? "drop-before" : "drop-after");
    if (drop && kind === "group" && drop.kind === "group" && drop.id === id && drag?.kind === "item") c.push("drop-into");
    return c.join(" ");
  };

  return { drag, drop, grip, cls };
}
