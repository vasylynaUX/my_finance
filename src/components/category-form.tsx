"use client";

import { useState } from "react";
import { useBudget } from "@/components/budget";
import { Ui } from "@/components/ui/icons";
import { Chip, ConfirmDelete, Modal } from "@/components/ui/kit";
import { COLORS, tagLabel, type Group } from "@/lib/types";

/** Нова категорія або зміна наявної: назва й колір. */
export function CategoryForm({ group, onClose }: { group?: Group; onClose: () => void }) {
  const { addGroup, updateGroup, deleteGroup, showToast, catsOf } = useBudget();
  const [name, setName] = useState(group?.name ?? "");
  const [color, setColor] = useState(group?.color ?? COLORS[0]);
  const [atStart, setAtStart] = useState(false);
  const [busy, setBusy] = useState(false);
  const count = group ? catsOf(group.id).length : 0;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    setBusy(true);
    try {
      if (group) {
        if (n !== group.name || color !== group.color) await updateGroup(group.id, { name: n, color });
        showToast(`Збережено: ${n}`);
      } else {
        await addGroup({ name: n, color, atStart });
        showToast(`Категорію «${n}» створено`);
      }
      onClose();
    } catch { setBusy(false); }
  }

  return (
    <Modal title={group ? "Категорія" : "Нова категорія"}
      sub={group?.tag ? `Постійна категорія з тегом «${tagLabel(group.tag)}»: тег лишається після перейменування` : "Назва й колір — решту можна змінити пізніше"}
      onClose={onClose}
      footer={
        <>
          {group && !group.tag ? (
            count ? <span className="lb">Щоб видалити категорію, спершу перенесіть з неї витрати</span> : (
              <ConfirmDelete question={`Видалити «${group.name}»?`} busy={busy}
                onYes={async () => { setBusy(true); try { await deleteGroup(group.id); onClose(); } catch { setBusy(false); } }} />
            )
          ) : null}
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>Скасувати</button>
          <button type="submit" form="cat-form" className="btn pri" disabled={busy || !name.trim()}>
            {group ? "Зберегти" : <><Ui k="plus" stroke={2.4} />Створити категорію</>}
          </button>
        </>
      }>
      <form id="cat-form" onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="field">
          <label className="lb" htmlFor="cf-name">Назва категорії</label>
          <input id="cf-name" className="input" value={name} maxLength={40} autoFocus placeholder="Наприклад, Подорожі" onChange={(e) => setName(e.target.value)} />
        </div>
        <fieldset className="field">
          <legend className="lb">Колір</legend>
          <div className="swatches">
            {[...new Set([...COLORS, color])].map((c, i) => (
              <button key={c} type="button" aria-label={`Колір ${i + 1}`} aria-pressed={color === c} style={{ background: c }} onClick={() => setColor(c)}>
                {color === c ? <Ui k="check" size={18} stroke={3} /> : null}
              </button>
            ))}
          </div>
        </fieldset>
        {!group ? (
          <fieldset className="field">
            <legend className="lb">Де показати</legend>
            <div className="seg dark grid2" role="radiogroup" aria-label="Де показати">
              <button type="button" role="radio" aria-checked={!atStart} onClick={() => setAtStart(false)}>Наприкінці списку</button>
              <button type="button" role="radio" aria-checked={atStart} onClick={() => setAtStart(true)}>На початку</button>
            </div>
          </fieldset>
        ) : null}
        <div className="field">
          <span className="lb">Попередній вигляд</span>
          <div style={{ borderRadius: 14, border: "1px solid var(--line)", background: "var(--bg)" }}>
            <div className="row" style={{ padding: "8px 12px" }}>
              <span className="dot" style={{ background: color, width: 12, height: 12 }} />
              <b style={{ fontSize: 16 }}>{name.trim() || "Нова категорія"}</b>
              {group?.tag ? <Chip color="#C9CBD1" bg="#26282E">постійна · {tagLabel(group.tag)}</Chip> : <Chip color="var(--acc-txt)" bg="var(--acc-bg)">ваша категорія</Chip>}
              <span className="lb">{count} {count === 1 ? "витрата" : "витрат"}</span>
            </div>
            <p className="lb" style={{ margin: 0, padding: "12px 16px 14px", borderTop: "1px solid var(--line)" }}>Так категорія виглядатиме на «Плані» й у «Категоріях».</p>
          </div>
        </div>
        {!group ? <p className="lb" style={{ margin: 0, lineHeight: 1.5 }}>Витрати в нову категорію можна додати кнопкою «+» або перетягнути з інших категорій.</p> : null}
      </form>
    </Modal>
  );
}
