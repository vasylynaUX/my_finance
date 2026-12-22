"use client";

import { useEffect, useState } from "react";
import { Svg, Ui } from "@/components/ui/icons";
import { Menu } from "@/components/ui/kit";
import { DeleteGroup, GroupForm, ShareDialog } from "@/components/wishlist/group-dialogs";
import { useWishes } from "@/components/wishlist/provider";
import { WishForm } from "@/components/wishlist/wish-form";
import { plural } from "@/lib/logic";
import { Switch, Thumb } from "@/components/wishlist/ui";
import { price, prioOf, priceSum, sortWishes, type Wish, type WishGroup } from "@/lib/wishlist";

const DOTS = ["#5B8DEF", "#E879C6", "#F5B53D", "#2EC4B6", "#A48BFF", "#FF9F45", "#9BD84A", "#FF6B6B"];
const COLLAPSED_KEY = "wishlist-collapsed";

type FormState = { wish: Wish | null; group?: string } | null;
type GroupDialog = { kind: "new" } | { kind: "rename" | "share" | "delete"; group: WishGroup } | null;

export function WishBoard() {
  const w = useWishes();
  const [form, setForm] = useState<FormState>(null);
  const [dlg, setDlg] = useState<GroupDialog>(null);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? "[]");
      // Згорнуті колонки лишаються згорнутими після повернення на сторінку.
      if (Array.isArray(s)) setCollapsed(s); // eslint-disable-line react-hooks/set-state-in-effect
    } catch {}
  }, []);
  const toggle = (id: string) => {
    const next = collapsed.includes(id) ? collapsed.filter((x) => x !== id) : [...collapsed, id];
    setCollapsed(next);
    try { localStorage.setItem(COLLAPSED_KEY, JSON.stringify(next)); } catch {}
  };

  const groups = [...w.groups].sort((a, b) => a.sort - b.sort);
  const open = w.wishes.filter((x) => !x.received_at);
  const got = w.wishes.length - open.length;
  const sharedN = groups.filter((g) => g.shared).length;
  const surpriseN = groups.filter((g) => g.surprise).length;

  return (
    <main className="wrap wide">
      <div className="pbar">
        <div className="page-title">
          <h1>Вішліст</h1>
          <p>{groups.length} {plural(groups.length, "група", "групи", "груп")} · {w.wishes.length} {plural(w.wishes.length, "бажання", "бажання", "бажань")} · у кожної групи своє посилання</p>
        </div>
        <div className="spacer" />
        {groups.length ? (
          <div className="row">
            <button type="button" className="btn" onClick={() => setForm({ wish: null })}><Ui k="plus" />Нове бажання</button>
            <button type="button" className="btn pri" onClick={() => setDlg({ kind: "new" })}><Ui k="plus" />Створити групу</button>
          </div>
        ) : null}
      </div>

      {w.error ? <div className="warn" role="alert">Не вдалося завантажити вішліст: {w.error}</div>
        : !w.ready ? <p className="lb">Завантажую вішліст…</p>
        : !groups.length ? (
          <FirstGroup />
        ) : (
          <>
            <div className="tiles">
              <div className="card tile"><span className="k">Бажань</span><span className="v">{open.length}</span><span className="h">ще не отримані</span></div>
              <div className="card tile"><span className="k">Сума бажань</span><span className="v wl-sum">{priceSum(open) || "—"}</span><span className="h">за цінами з сайтів</span></div>
              <div className="card tile free"><span className="k">Отримано</span><span className="v">{got}</span><span className="h">подарунки, що вже в тебе</span></div>
              <div className="card tile"><span className="k">Відкриті посилання</span><span className="v">{sharedN}</span><span className="h">з них зі сюрпризом: {surpriseN}</span></div>
            </div>

            <div className="row" style={{ justifyContent: "space-between" }}>
              <h2 className="wl-h2">Групи</h2>
              <span className="lb">колонку можна згорнути</span>
            </div>
            <div className="wl-board">
              {groups.map((g, i) => (
                <Column key={g.id} group={g} color={DOTS[i % DOTS.length]} closed={collapsed.includes(g.id)} onToggle={() => toggle(g.id)}
                  onOpen={(wish) => setForm({ wish })} onAdd={() => setForm({ wish: null, group: g.id })} onDialog={(kind) => setDlg({ kind, group: g })} />
              ))}
              <button type="button" className="wl-newcol" onClick={() => setDlg({ kind: "new" })}><Ui k="plus" size={20} />Нова група</button>
            </div>
          </>
        )}

      {form ? <WishForm wish={form.wish} preset={form.group} onClose={() => setForm(null)} /> : null}
      {dlg?.kind === "new" ? <GroupForm group={null} onClose={() => setDlg(null)} /> : null}
      {dlg?.kind === "rename" ? <GroupForm group={dlg.group} onClose={() => setDlg(null)} /> : null}
      {dlg?.kind === "share" ? <ShareDialog groupId={dlg.group.id} onClose={() => setDlg(null)} /> : null}
      {dlg?.kind === "delete" ? <DeleteGroup group={dlg.group} onClose={() => setDlg(null)} /> : null}
    </main>
  );
}

/** Готові назви для першої групи бажань. */
const GROUP_IDEAS = [
  { name: "День народження", icon: "gift" },
  { name: "Новий рік", icon: "beauty" },
  { name: "Для дому", icon: "home" },
];

function FirstGroup() {
  const w = useWishes();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const n = name.trim();
  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!n || busy) return;
    setBusy(true);
    w.addGroup(n).catch(() => setBusy(false));
  }
  return (
    <section className="card pad starter wl-start" aria-labelledby="wl-start">
      <div>
        <h2 id="wl-start">Для якої нагоди збираєш бажання?</h2>
        <p>Обери назву групи або впиши свою. У групи буде своє посилання: друзі побачать бажання й зможуть забронювати подарунок.</p>
      </div>
      <div className="chips">
        {GROUP_IDEAS.map((x) => <button key={x.name} type="button" aria-pressed={name === x.name} onClick={() => setName(x.name)}><Svg k={x.icon} size={20} />{x.name}</button>)}
      </div>
      <form onSubmit={save}>
        <label className="field"><span className="lb">Назва групи</span>
          <input className="input" value={name} maxLength={60} placeholder="Наприклад, Друзі" onChange={(e) => setName(e.target.value)} /></label>
        <button type="submit" className="btn pri" disabled={!n || busy}><Ui k="plus" />Створити групу</button>
      </form>
    </section>
  );
}

function Column({ group, color, closed, onToggle, onOpen, onAdd, onDialog }: {
  group: WishGroup;
  color: string;
  closed: boolean;
  onToggle: () => void;
  onOpen: (w: Wish) => void;
  onAdd: () => void;
  onDialog: (kind: "rename" | "share" | "delete") => void;
}) {
  const w = useWishes();
  const ids = w.links.filter((l) => l.group_id === group.id).map((l) => l.wish_id);
  const items = sortWishes(w.wishes.filter((x) => ids.includes(x.id)));
  const total = priceSum(items.filter((x) => !x.received_at));
  const bodyId = `wl-col-${group.id}`;
  return (
    <section className="card wl-col" aria-label={`Група ${group.name}`}>
      <div className="wl-col-head">
        <div className="row" style={{ flexWrap: "nowrap", gap: 8 }}>
          <button type="button" className="ib small wl-chev" aria-expanded={!closed} aria-controls={bodyId}
            aria-label={closed ? `Розгорнути групу ${group.name}` : `Згорнути групу ${group.name}`} onClick={onToggle}>
            <Ui k="chevron" size={16} />
          </button>
          <span className="dot" style={{ background: color }} />
          <h3 className="wl-col-name">{group.name}</h3>
          <Menu label={`Дії з групою ${group.name}`} items={[
            { label: "Перейменувати", icon: "rename", run: () => onDialog("rename") },
            { label: "Посилання й доступ", icon: "link", run: () => onDialog("share") },
            "sep",
            { label: "Видалити групу", icon: "trash", run: () => onDialog("delete"), danger: true },
          ]} />
        </div>
        <span className="lb">{items.length} {plural(items.length, "бажання", "бажання", "бажань")}{total ? ` · ${total}` : ""}{!group.shared ? " · доступ закрито" : ""}</span>
        {!closed ? (
          <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
            <Switch label="Сюрприз" on={group.surprise} onChange={(v) => w.setSurprise(group.id, v).catch(() => {})} />
            <button type="button" className="btn small acc" onClick={() => onDialog("share")}><Ui k="link" size={14} />Посилання</button>
          </div>
        ) : null}
      </div>
      {!closed ? (
        <div className="wl-col-body" id={bodyId}>
          {group.surprise ? <p className="wl-note"><Ui k="eyeoff" size={14} />Бронювання приховані від тебе</p> : null}
          {items.length ? items.map((x) => (
            <WishCard key={x.id} wish={x} reserved={w.reserved.includes(x.id)} groupId={group.id} onOpen={() => onOpen(x)} />
          )) : <p className="empty" style={{ padding: "4px 4px 0" }}>Тут поки порожньо</p>}
          <button type="button" className="dashed" onClick={onAdd}><Ui k="plus" />Додати бажання</button>
        </div>
      ) : null}
    </section>
  );
}

function WishCard({ wish, reserved, groupId, onOpen }: { wish: Wish; reserved: boolean; groupId: string; onOpen: () => void }) {
  const w = useWishes();
  const others = w.links.filter((l) => l.wish_id === wish.id && l.group_id !== groupId)
    .map((l) => w.groups.find((g) => g.id === l.group_id)?.name).filter(Boolean);
  const p = prioOf(wish.priority);
  return (
    <button type="button" className={`wl-card${wish.received_at ? " got" : ""}`} onClick={onOpen} aria-label={`${wish.title}. Відкрити`}>
      <Thumb src={wish.image_url} size={56} />
      <span className="wl-card-body">
        <span className="wl-card-title">{wish.title}</span>
        <span className="row" style={{ gap: 6 }}>
          {wish.price != null ? <b className="num">{price(wish.price, wish.currency)}</b> : null}
          <span className="chip" style={{ color: p.color, background: p.bg }}>{p.label}</span>
          {reserved && !wish.received_at ? <span className="chip" style={{ color: "#F2C14E", background: "#2B2412" }}>Заброньовано</span> : null}
          {wish.received_at ? <span className="chip" style={{ color: "var(--ok)", background: "#16241D" }}>Отримано</span> : null}
        </span>
        {others.length ? <small>також у {others.length > 1 ? "групах" : "групі"} {others.map((n) => `«${n}»`).join(", ")}</small> : null}
      </span>
    </button>
  );
}
