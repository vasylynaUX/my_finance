"use client";

import { useEffect, useState } from "react";
import { useFinds } from "@/components/finds/provider";
import { ShareHelp } from "@/components/finds/share-help";
import { SiteForm } from "@/components/finds/site-form";
import { SiteIcon } from "@/components/finds/site-icon";
import { Ui } from "@/components/ui/icons";
import { filterSites, hostOf, sharedUrl, usedTags, type Site } from "@/lib/finds";
import { isoDate, todayIso } from "@/lib/period";
import { plural } from "@/lib/logic";
import { safeHref } from "@/lib/wishlist";

const DAY = new Intl.DateTimeFormat("uk-UA", { day: "numeric", month: "long" });
const DAY_YEAR = new Intl.DateTimeFormat("uk-UA", { day: "numeric", month: "long", year: "numeric" });
function added(iso: string): string {
  const d = new Date(iso);
  const day = isoDate(d);
  if (day === todayIso()) return "сьогодні";
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (day === isoDate(y)) return "вчора";
  return (d.getFullYear() === new Date().getFullYear() ? DAY : DAY_YEAR).format(d);
}

type FormState = { site: Site | null; shared?: string } | null;

export function FindsList() {
  const f = useFinds();
  const [q, setQ] = useState("");
  const [fresh, setFresh] = useState(false);
  const [tag, setTag] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(null);
  const [help, setHelp] = useState(false);
  const { ready, error } = f;

  // Сюди веде «Поділитися». Адресу одразу прибираємо, щоб оновлення сторінки не відкривало форму знову.
  // hashchange: повторне «Поділитися» на iPhone може відкрити вже відкриту сторінку.
  useEffect(() => {
    if (!ready || error) return;
    const take = () => {
      const { search, hash } = window.location;
      if (!search && !hash) return;
      const shared = sharedUrl(search, hash);
      window.history.replaceState(null, "", "/finds");
      if (shared) setForm({ site: null, shared });
    };
    take();
    window.addEventListener("hashchange", take);
    return () => window.removeEventListener("hashchange", take);
  }, [ready, error]);

  const tags = usedTags(f.sites);
  // Тег міг зникнути разом з останнім сайтом.
  const activeTag = tags.some((t) => t.tag === tag) ? tag : null;
  const freshN = f.sites.filter((s) => !s.opened_at).length;
  const onlyFresh = fresh && freshN > 0;
  const shown = filterSites(f.sites, { q, fresh: onlyFresh, tag: activeTag });
  const total = f.sites.length;
  const reset = () => { setQ(""); setFresh(false); setTag(null); };
  const add = () => setForm({ site: null });

  return (
    <main className="wrap mid finds">
      <div className="pbar">
        <div className="page-title">
          <h1>Знахідки</h1>
          {total ? <p>{total} {plural(total, "сайт", "сайти", "сайтів")}{freshN ? ` · ${freshN} ${plural(freshN, "новий", "нові", "нових")}` : ""}</p> : null}
        </div>
        <div className="spacer" />
        {f.ready && !f.error ? <button type="button" className="btn pri fn-add-top" onClick={add}><Ui k="plus" />Додати сайт</button> : null}
      </div>

      {f.error ? <div className="warn" role="alert">Не вдалося завантажити «Знахідки»: {f.error}</div>
        : !f.ready ? <p className="lb">Завантажую сайти…</p>
        : !total ? (
          <section className="card pad fn-empty">
            <h2>Збережи перший сайт</h2>
            <p>Магазини, косметика, декор, курси: усе, куди хочеш повернутися. Встав посилання, обери тег і допиши, що тут купуєш.</p>
          </section>
        ) : (
          <>
            <div className="fn-tools">
              <label className="search"><Ui k="search" size={18} /><input type="search" aria-label="Пошук" placeholder="Пошук за назвою чи описом" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} />
                {q ? <button type="button" className="fn-clear" aria-label="Очистити пошук" onClick={() => setQ("")}><Ui k="close" /></button> : null}</label>
              <div className="fn-filters" role="group" aria-label="Фільтри">
                <button type="button" className="fn-chip" aria-pressed={!onlyFresh && !activeTag} onClick={() => { setFresh(false); setTag(null); }}>Усі</button>
                {freshN ? <button type="button" className="fn-chip" aria-pressed={onlyFresh} onClick={() => setFresh(!onlyFresh)}>Нові {freshN}</button> : null}
                {tags.map((t) => <button key={t.tag} type="button" className="fn-chip" aria-pressed={activeTag === t.tag} onClick={() => setTag(activeTag === t.tag ? null : t.tag)}>{t.tag} {t.n}</button>)}
              </div>
            </div>
            {shown.length ? (
              <ul className="fn-list">
                {shown.map((s) => (
                  <li key={s.id}>
                    <a href={safeHref(s.url)} target="_blank" rel="noopener noreferrer" onClick={() => f.markOpened(s.id)} onAuxClick={(e) => { if (e.button === 1) f.markOpened(s.id); }}>
                      <SiteIcon key={s.icon_url} url={s.url} icon={s.icon_url} title={s.title} />
                      <span className="fn-main">
                        <span className="fn-name"><b>{s.title}</b>{s.opened_at ? null : <span className="fn-new">Нове</span>}</span>
                        {s.note ? <span className="fn-text">{s.note}</span> : null}
                        <span className="fn-meta">{[hostOf(s.url) === s.title ? "" : hostOf(s.url), ...s.tags, added(s.created_at)].filter(Boolean).join(" · ")}</span>
                      </span>
                    </a>
                    <button type="button" className="ib" aria-label={`Змінити: ${s.title}`} onClick={() => setForm({ site: s })}><Ui k="dots" size={20} /></button>
                  </li>
                ))}
              </ul>
            ) : <p className="empty fn-none">Нічого не знайдено. <button type="button" className="text-link" onClick={reset}>Показати всі</button></p>}
          </>
        )}
      {f.ready && !f.error ? <>
        <p className="lb fn-help"><button type="button" className="text-link" onClick={() => setHelp(true)}>Як зберігати через «Поділитися» на телефоні</button></p>
        <div className="fn-add"><button type="button" className="btn pri" onClick={add}><Ui k="plus" size={22} />Додати сайт</button></div>
      </> : null}

      {form ? <SiteForm site={form.site} shared={form.shared} key={form.site?.id ?? form.shared ?? "new"} onClose={() => setForm(null)} /> : null}
      {help ? <ShareHelp onClose={() => setHelp(false)} /> : null}
    </main>
  );
}
