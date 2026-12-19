"use client";

import { useState } from "react";
import { Ui } from "@/components/ui/icons";
import { Modal } from "@/components/ui/kit";
import { Switch } from "@/components/wishlist/ui";
import { useWishes } from "@/components/wishlist/provider";
import { plural } from "@/lib/logic";
import { publicOrigin, shareUrl, type WishGroup } from "@/lib/wishlist";

/** Нова група або перейменування. */
export function GroupForm({ group, onClose }: { group: WishGroup | null; onClose: () => void }) {
  const w = useWishes();
  const [name, setName] = useState(group?.name ?? "");
  const [busy, setBusy] = useState(false);
  const n = name.trim();
  const save = async () => {
    if (!n || busy) return;
    setBusy(true);
    try {
      if (group) { if (n !== group.name) await w.renameGroup(group.id, n); } else await w.addGroup(n);
      onClose();
    } catch { setBusy(false); }
  };
  return (
    <Modal title={group ? "Перейменувати групу" : "Нова група"} sub={group ? undefined : "Для кого цей список: друзі, родина, колеги…"} onClose={onClose} width={480}
      footer={<>
        <span className="spacer" />
        <button type="button" className="btn" onClick={onClose}>Скасувати</button>
        <button type="button" className="btn pri" disabled={!n || busy} onClick={save}>{group ? "Зберегти" : "Створити"}</button>
      </>}>
      <label className="field">
        <span className="lb">Назва групи</span>
        <input className="input" autoFocus value={name} maxLength={60} placeholder="Наприклад, Друзі"
          onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); }} />
      </label>
    </Modal>
  );
}

/** Видалення групи: бажання, що є лише в ній, видаляються теж. */
export function DeleteGroup({ group, onClose }: { group: WishGroup; onClose: () => void }) {
  const w = useWishes();
  const [busy, setBusy] = useState(false);
  const ids = w.links.filter((l) => l.group_id === group.id).map((l) => l.wish_id);
  const only = ids.filter((id) => !w.links.some((l) => l.wish_id === id && l.group_id !== group.id)).length;
  const shared = ids.length - only;
  return (
    <Modal title={`Видалити групу «${group.name}»?`} onClose={onClose} width={480}
      footer={<>
        <span className="spacer" />
        <button type="button" className="btn" onClick={onClose}>Ні</button>
        <button type="button" className="btn danger" disabled={busy} onClick={() => { setBusy(true); w.removeGroup(group.id).then(onClose, () => setBusy(false)); }}><Ui k="trash" />Так, видалити</button>
      </>}>
      <p className="lb" style={{ margin: 0, lineHeight: 1.6 }}>
        Посилання на групу перестане працювати.
        {only ? <> Разом із нею видаляться {only} {plural(only, "бажання", "бажання", "бажань")}, яких немає в інших групах.</> : null}
        {shared ? <> {shared} {plural(shared, "бажання лишиться", "бажання лишаться", "бажань лишаться")} в інших групах.</> : null}
        {group.surprise && ids.length ? <> На ці бажання вже можуть бути плани.</> : null}
      </p>
    </Modal>
  );
}

/** Посилання групи, сюрприз, доступ, нове посилання. */
export function ShareDialog({ groupId, onClose }: { groupId: string; onClose: () => void }) {
  const w = useWishes();
  const group = w.groups.find((g) => g.id === groupId);
  const [copied, setCopied] = useState(false);
  const [askNew, setAskNew] = useState(false);
  if (!group) return null;
  const url = shareUrl(group.share_token, publicOrigin(typeof window === "undefined" ? "" : window.location.origin));
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { (document.getElementById("wl-share-url") as HTMLInputElement | null)?.select(); }
  };
  return (
    <Modal title={`Поділитися «${group.name}»`} onClose={onClose} width={520}
      footer={<><span className="spacer" /><button type="button" className="btn pri" onClick={onClose}>Готово</button></>}>
      <div className="field">
        <label className="lb" htmlFor="wl-share-url">Посилання</label>
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <input id="wl-share-url" className="input" readOnly value={url} onFocus={(e) => e.target.select()} disabled={!group.shared} />
          <button type="button" className="btn pri" onClick={copy} disabled={!group.shared}><Ui k={copied ? "check" : "copy"} />{copied ? "Скопійовано" : "Копіювати"}</button>
        </div>
        <span className="lb">{group.shared ? "Хто має посилання, бачить лише цю групу і може бронювати бажання. Імен ніхто не бачить." : "Доступ закрито: за посиланням зараз відкривається повідомлення, що список недоступний."}</span>
      </div>
      <div className="wl-share-opts">
        <Switch label="Режим сюрпризу" hint="Ти не бачиш, що вже забронювали" on={group.surprise} onChange={(v) => w.setSurprise(group.id, v).catch(() => {})} />
        <Switch label="Доступ за посиланням" hint="Вимкни, щоб тимчасово закрити список" on={group.shared} onChange={(v) => w.setShared(group.id, v).catch(() => {})} />
      </div>
      <div className="wl-newlink">
        <div>
          <b>Нове посилання</b>
          <span className="lb">Старе одразу перестане працювати. Бронювання збережуться.</span>
        </div>
        {askNew ? (
          <span className="row" style={{ flexWrap: "nowrap" }}>
            <button type="button" className="btn small danger" onClick={() => { setAskNew(false); w.newLink(group.id).catch(() => {}); }}>Так, замінити</button>
            <button type="button" className="btn small" onClick={() => setAskNew(false)}>Ні</button>
          </span>
        ) : <button type="button" className="btn small danger" onClick={() => setAskNew(true)}><Ui k="refresh" size={14} />Згенерувати</button>}
      </div>
    </Modal>
  );
}
