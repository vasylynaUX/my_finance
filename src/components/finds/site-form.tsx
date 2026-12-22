"use client";

import { useEffect, useRef, useState } from "react";
import { fetchSiteInfo, useFinds, type SiteInfo } from "@/components/finds/provider";
import { SiteIcon } from "@/components/finds/site-icon";
import { Ui } from "@/components/ui/icons";
import { Modal } from "@/components/ui/kit";
import { findUrl, hostOf, MAX_TAGS, sameTag, tagChoices, type Site } from "@/lib/finds";

/** На телефоні діалог стоїть над клавіатурою: скільки екрана вона закрила, браузер каже через visualViewport. */
function useKeyboardInset() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const set = () => {
      // Збільшення двома пальцями теж змінює visualViewport, але це не клавіатура.
      const kb = vv.scale > 1.05 ? 0 : Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      root.style.setProperty("--kb", `${kb}px`);
      root.toggleAttribute("data-kb", kb > 120);
    };
    set();
    vv.addEventListener("resize", set);
    vv.addEventListener("scroll", set);
    return () => {
      vv.removeEventListener("resize", set);
      vv.removeEventListener("scroll", set);
      root.style.removeProperty("--kb");
      root.removeAttribute("data-kb");
    };
  }, []);
}

/** Додавання або зміна сайту. shared — адреса, якою поділилися з іншого застосунку. */
export function SiteForm({ site, shared, onClose }: { site: Site | null; shared?: string; onClose: () => void }) {
  const f = useFinds();
  const [cur, setCur] = useState<Site | null>(site);
  const [url, setUrl] = useState(site?.url ?? "");
  const [text, setText] = useState("");
  const [title, setTitle] = useState(site?.title ?? "");
  const [icon, setIcon] = useState(site?.icon_url ?? "");
  const [note, setNote] = useState(site?.note ?? "");
  const [tags, setTags] = useState<string[]>(site?.tags ?? []);
  const [made, setMade] = useState<string[]>([]);
  const [naming, setNaming] = useState(false);
  const [newTag, setNewTag] = useState("");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const info = useRef<Promise<SiteInfo> | null>(null);
  const typedTitle = useRef(false);
  const alive = useRef(true);
  const input = useRef<HTMLInputElement>(null);
  useKeyboardInset();
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  function start(raw: string) {
    const u = findUrl(raw);
    if (!u) { setMsg("Це не схоже на адресу сайту"); return; }
    const dup = f.existing(u);
    if (dup) {
      // Уже збережене не дублюємо: відкриваємо наявний запис.
      setCur(dup); setUrl(dup.url); setTitle(dup.title); setIcon(dup.icon_url); setNote(dup.note); setTags(dup.tags);
      setMsg("Цей сайт уже у списку");
      return;
    }
    setMsg(""); setUrl(u); setTitle(hostOf(u)); setLoading(true);
    const p = fetchSiteInfo(u);
    info.current = p;
    p.then((got) => {
      if (!alive.current) return;
      setLoading(false);
      if (got.title && !typedTitle.current) setTitle(got.title.slice(0, 160));
      setIcon(got.icon);
    });
  }
  const began = useRef(false);
  useEffect(() => {
    if (!shared || began.current) return;
    began.current = true;
    start(shared);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function paste() {
    try {
      const t = await navigator.clipboard.readText();
      if (findUrl(t)) return start(t);
      setMsg(t.trim() ? "У буфері не адреса сайту. Скопіюй посилання й спробуй ще раз" : "Спершу скопіюй посилання на сайт");
    } catch {
      setMsg("Браузер не дав вставити самостійно. Встав посилання в поле");
      input.current?.focus();
    }
  }

  function withNewTag(): string[] {
    const t = newTag.trim().replace(/\s+/g, " ").slice(0, 30);
    setNaming(false); setNewTag("");
    if (!t) return tags;
    const known = tagChoices(f.sites, [...made, ...tags]).find((x) => sameTag(x, t));
    if (!known) setMade((m) => [...m, t]);
    const name = known ?? t;
    const next = tags.includes(name) || tags.length >= MAX_TAGS ? tags : [...tags, name];
    setTags(next);
    return next;
  }

  async function save() {
    if (busy) return;
    setBusy(true);
    const row = { title: title.trim() || hostOf(url), icon_url: icon, note: note.trim(), tags: naming ? withNewTag() : tags };
    try {
      if (cur) await f.save(cur.id, row);
      else await f.add({ url, ...row }, loading ? info.current ?? undefined : undefined);
      onClose();
    } catch { setBusy(false); }
  }

  const step = url ? "details" : "link";
  const status = msg ? <p className="lb fn-msg" role="status">{msg}</p> : null;
  return (
    <Modal title={cur ? "Змінити сайт" : "Новий сайт"} width={480} className="sheet" onClose={onClose}
      footer={step === "details" ? <>
        {cur ? <button type="button" className="btn danger fn-del" aria-label="Видалити" disabled={busy}
          onClick={() => { setBusy(true); f.remove(cur).then(onClose, () => setBusy(false)); }}><Ui k="trash" size={20} /></button> : null}
        <button type="submit" form="fn-form" className="btn pri fn-save" disabled={busy}>Зберегти</button>
      </> : null}>
      {step === "link" ? (
        <form id="fn-link" className="fn-form" onSubmit={(e) => { e.preventDefault(); start(text); }}>
          <button type="button" className="btn pri fn-paste" onClick={paste}><Ui k="paste" size={22} />Вставити посилання</button>
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <input ref={input} className="input" aria-label="Адреса сайту" placeholder="або впиши адресу" inputMode="url" enterKeyHint="go"
              autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} value={text}
              onChange={(e) => { setText(e.target.value); setMsg(""); }}
              onPaste={(e) => { const t = e.clipboardData.getData("text"); if (findUrl(t)) { e.preventDefault(); start(t); } }} />
            {text.trim() ? <button type="submit" className="btn">Далі</button> : null}
          </div>
          {status}
        </form>
      ) : (
        <form id="fn-form" className="fn-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
          {status}
          <div className="fn-site">
            <SiteIcon key={icon} url={url} icon={icon} title={title} />
            <div>
              <input className="fn-title" aria-label="Назва сайту" value={title} maxLength={160} enterKeyHint="done"
                onChange={(e) => { typedTitle.current = true; setTitle(e.target.value); }} />
              <span className="lb" role="status">{loading ? "Підтягую назву й іконку…" : hostOf(url)}</span>
            </div>
          </div>
          <div className="fn-tags" role="group" aria-label="Теги">
            {tagChoices(f.sites, [...made, ...tags]).map((t) => {
              const on = tags.includes(t);
              return <button key={t} type="button" className="fn-chip" aria-pressed={on} disabled={!on && tags.length >= MAX_TAGS}
                onClick={() => setTags(on ? tags.filter((x) => x !== t) : [...tags, t])}>{t}</button>;
            })}
            {naming ? (
              <input className="fn-newtag" aria-label="Новий тег" placeholder="Назва тегу" autoFocus maxLength={30} enterKeyHint="done" value={newTag}
                onChange={(e) => setNewTag(e.target.value)} onBlur={withNewTag}
                onKeyDown={(e) => {
                  if (e.key === "Enter") { e.preventDefault(); withNewTag(); }
                  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setNaming(false); setNewTag(""); }
                }} />
            ) : <button type="button" className="fn-chip add" onClick={() => setNaming(true)}>+ Тег</button>}
          </div>
          <textarea className="input fn-note" aria-label="Що тут купую або для чого цей сайт" placeholder="Що тут купую або для чого цей сайт"
            rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </form>
      )}
    </Modal>
  );
}
