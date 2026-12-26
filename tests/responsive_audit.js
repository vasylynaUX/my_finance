// Перевірка адаптивності всіх сторінок на телефонах (iPhone, Android), планшетах і десктопі в демо-режимі.
// NEXT_PUBLIC_DEMO=1 npx next dev -p 3123, потім NODE_PATH=$(npm root -g) node tests/responsive_audit.js
// Чекліст: сторінка не ширша за екран; жоден елемент не вилазить за край; на сенсорних екранах поля мають шрифт ≥ 16px
// (інакше iPhone збільшує сторінку при фокусі); кнопки й галочки не дрібніші за палець. Скріншоти — в OUT (/tmp/responsive).
// Вибірково: DEVS=se-375,ipad-768 PAGES=plan,wishlist.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const BASE = 'http://localhost:3123';
const OUT = process.env.OUT || '/tmp/responsive';
const STATE = OUT + '/state.json';
fs.mkdirSync(OUT, { recursive: true });
const DEV = {
  'se-375': { viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  'iphone-393': { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
  'android-360': { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
  'pixel-412': { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2.6 },
  'ipad-768': { viewport: { width: 768, height: 1024 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  'ipad-1024': { viewport: { width: 1024, height: 768 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  'land-800': { viewport: { width: 800, height: 1280 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  'desk-1440': { viewport: { width: 1440, height: 900 } },
};
const only = process.env.DEVS ? process.env.DEVS.split(',') : Object.keys(DEV);
const pagesFor = (guest) => [
  ['plan', '/finance/plan'], ['overview', '/finance/overview'], ['categories', '/finance/categories'], ['operations', '/finance/operations'], ['supplies', '/finance/supplies'],
  ['goals-mood', '/goals#Мудборд'], ['goals-list', '/goals#Список цілей'], ['goals-mandala', '/goals#Мандала'], ['goals-habits', '/goals#Трекер звичок'],
  ['wishlist', '/wishlist'], ['finds', '/finds'], ['guest', guest], ['login', '/login'],
];
const onlyP = process.env.PAGES ? process.env.PAGES.split(',') : null;
async function seed(br) {
  
  const ctx = await br.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: 'dark', locale: 'uk-UA', timezoneId: 'Europe/Kyiv' });
  const pg = await ctx.newPage();
  const w = (t) => pg.waitForTimeout(t);
  await pg.goto(BASE + '/finance/plan'); await pg.evaluate('localStorage.clear()'); await pg.goto(BASE + '/finance/plan');
  await pg.getByRole('button', { name: 'Орендую житло' }).click();
  await pg.getByRole('button', { name: 'Додати 13 витрат' }).click(); await w(500);
  if (await pg.getByRole('button', { name: 'Почати з нуля' }).count()) { await pg.getByRole('button', { name: 'Почати з нуля' }).click(); await w(300); }
  await pg.getByRole('button', { name: 'Додати дохід' }).click();
  await pg.fill('#if-name', 'Зарплата'); await pg.fill('#if-exp', '73000'); await pg.fill('#if-got', '70000');
  await pg.locator('dialog[open]').getByRole('button', { name: 'Зберегти', exact: true }).click(); await w(300);
  const set = async (l, v) => { const e = pg.getByLabel(l, { exact: true }); await e.click(); await e.fill(String(v)); await e.press('Enter'); await w(120); };
  await set('План: Оренда', 23000); await set('Факт: Оренда', 23000); await set('План: Зв\'язок та інтернет', 500); await set('План: Продукти', 6000); await set('Факт: Продукти', 7200);
  // goals
  await pg.goto(BASE + '/goals'); await pg.waitForSelector('text=Цілі на');
  await pg.getByRole('button', { name: 'Додати слово року' }).click();
  await pg.getByLabel('Слово року', { exact: true }).fill('Сміливість'); await pg.getByLabel('Слово року', { exact: true }).press('Enter');
  await pg.getByRole('tab', { name: 'Мудборд' }).click(); await w(300);
  for (const t of ['Маленькі кроки щодня', 'Подорож до Японії']) {
    await pg.getByRole('button', { name: 'Додати напис' }).click();
    await pg.locator('.modal textarea').fill(t);
    await pg.locator('.modal').getByRole('button', { name: 'Зберегти' }).click(); await w(300);
  }
  await pg.getByRole('tab', { name: 'Список цілей' }).click(); await w(300);
  await pg.getByRole('button', { name: 'Створити порожній список' }).click(); await w(300);
  for (const t of ['Пробігти півмарафон', 'Прочитати 24 книжки', 'Навчитися серфінгу']) {
    await pg.getByLabel('Нова ціль', { exact: true }).fill(t);
    await pg.getByRole('button', { name: 'Додати', exact: true }).click(); await w(200);
  }
  await pg.getByRole('tab', { name: 'Трекер звичок' }).click(); await w(300);
  const hb = pg.getByRole('button', { name: /Додати звичку|Нова звичка|Створити звичку/ }).first();
  if (await hb.count()) { await hb.click(); await w(200); const m = pg.locator('.modal'); if (await m.count()) { await m.locator('input.input').first().fill('Спорт'); await m.getByRole('button', { name: /Зберегти|Створити|Додати/ }).last().click(); await w(300);} }
  // wishlist
  await pg.goto(BASE + '/wishlist'); await pg.waitForSelector("h1:has-text('Вішліст')");
  for (const g of ['Друзі', 'Родина']) {
    // Перша група: форма просто на сторінці, далі — у діалозі.
    if (await pg.locator('.wl-start').count()) { await pg.getByLabel('Назва групи').fill(g); await pg.getByRole('button', { name: 'Створити групу' }).click(); await w(250); continue; }
    await pg.getByRole('button', { name: 'Створити групу' }).first().click();
    await pg.getByLabel('Назва групи').fill(g); await pg.locator('.modal').getByRole('button', { name: 'Створити' }).click(); await w(250);
  }
  for (const [g, t, p] of [['Друзі', 'Навушники Sony WH-1000XM5 чорні', 13999], ['Родина', 'Гейзерна кавоварка', 1850], ['Родина', 'Сукня', 3200]]) {
    await pg.locator(`section[aria-label="Група ${g}"]`).getByRole('button', { name: 'Додати бажання' }).click();
    const m = pg.locator('.modal'); await m.getByLabel('Назва').fill(t); await m.getByLabel('Ціна').fill(String(p));
    await m.getByRole('button', { name: 'Зберегти' }).click(); await w(250);
  }
  await pg.locator('section[aria-label="Група Друзі"]').getByRole('button', { name: 'Посилання' }).click();
  const url = await pg.locator('#wl-share-url').inputValue();
  
  // finds
  await pg.evaluate(() => localStorage.setItem('finds-demo-v1', JSON.stringify([
    { id: 'f1', url: 'https://lliana.example/', title: 'Лляна майстерня', icon_url: '', note: 'Сорочки й сукні з льону', tags: ['Одяг'], opened_at: null, created_at: '2026-12-20T10:00:00Z' },
    { id: 'f2', url: 'https://duzhe-dovha-adresa-magazynu.example/', title: 'Дуже довга назва магазину, яка не вміщається в один рядок на телефоні', icon_url: '', note: 'Довгий опис без пробілів: ' + 'о'.repeat(80), tags: ['Косметика', 'Догляд', 'Тварини', 'Декор', 'Курси', 'Подарунки для друзів і родини'], opened_at: null, created_at: '2026-12-19T10:00:00Z' },
  ])));
  // supplies: дати відносно сьогодні, щоб були всі розділи й підказка в «Плані»
  await pg.evaluate(() => {
    const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv'); };
    const s = (id, name, x) => ({ id, name, size: '', price: null, tags: [], shelf_months: null, guess_days: null, spares: 0, remind_days: 7, category_id: null, paused: false, hint: null, created_at: '2026-01-01T00:00:00Z', ...x });
    const p = (id, supply_id, a, b = null, label = '') => ({ id, supply_id, label, opened_on: day(a), finished_on: b === null ? null : day(b), price: 720, created_at: '2026-01-01T00:00:00Z' });
    localStorage.setItem('supplies-tags', JSON.stringify(['Собака', 'Коти', 'Дуже довгий тег для перевірки']));
    localStorage.setItem('supplies-demo-v1', JSON.stringify({
      supplies: [s('a', 'Корм для собаки', { size: '12 кг', price: 2450, tags: ['Собака'] }), s('b', 'Вологий корм для котів із дуже довгою назвою', { price: 720, tags: ['Коти'], spares: 2 }),
        s('c', 'Крем', { price: 890, tags: ['Дуже довгий тег для перевірки'], shelf_months: 6, guess_days: 400 }), s('d', 'Шампунь', { tags: ['Коти'] }), s('e', 'Маска', { tags: ['Коти'], paused: true })],
      packs: [p('1', 'a', -60, -31), p('2', 'a', -28), p('3', 'b', -30, -11), p('4', 'b', -10, null, 'Лосось'), p('5', 'b', -5, null, 'Курка'), p('6', 'c', -90), p('7', 'd', -10), p('8', 'e', -50, -20)],
    }));
  });
  await ctx.storageState({ path: STATE });
  return url;
  
}

(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const guest = (await seed(br)).replace(BASE, '');
  const PAGES = pagesFor(guest);
  const report = [];
  for (const d of only) {
    const ctx = await br.newContext({ ...DEV[d], colorScheme: 'dark', locale: 'uk-UA', timezoneId: 'Europe/Kyiv', storageState: STATE });
    const pg = await ctx.newPage();
    for (const [name, url] of PAGES) {
      if (onlyP && !onlyP.includes(name)) continue;
      const [path, tab] = url.split('#');
      await pg.goto(BASE + path); await pg.waitForTimeout(900);
      if (tab) { await pg.getByRole('tab', { name: tab }).click().catch(()=>{}); await pg.waitForTimeout(400); }
      const r = await pg.evaluate(() => {
        const W = innerWidth, issues = [];
        const de = document.documentElement;
        if (de.scrollWidth > W + 1) issues.push(`PAGE-OVERFLOW scrollWidth=${de.scrollWidth}`);
        const desc = (e) => (e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : '') + ' "' + (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30) + '"');
        const inScroller = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll|hidden)/.test(s.overflowX)) return true; } return false; };
        const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !e.closest('[hidden]'); };
        const seen = new Set();
        for (const e of document.querySelectorAll('body *')) {
          if (!vis(e)) continue; const r = e.getBoundingClientRect();
          if ((r.right > W + 1 || r.left < -1) && !inScroller(e) && getComputedStyle(e).position !== 'fixed') { const k = desc(e); if (!seen.has(k) && seen.size < 8) { seen.add(k); issues.push(`OUT ${k} [${Math.round(r.left)}..${Math.round(r.right)}]`); } }
        }
        const bar = [...document.querySelectorAll('.top-in .brand, .top-in .nav a, .top-end > *')].filter(vis).map((e) => [e, e.getBoundingClientRect()]);
        bar.forEach(([a, x], i) => bar.slice(i + 1).forEach(([b, y]) => { if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) issues.push(`OVERLAP ${desc(a)} / ${desc(b)}`); }));
        const small = [];
        for (const e of document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary, [role=tab]')) {
          if (!vis(e)) continue; const r = e.getBoundingClientRect();
          const lab = e.closest('label'); const lr = lab ? lab.getBoundingClientRect() : null;
          const h = Math.max(r.height, lr ? lr.height : 0), w = Math.max(r.width, lr ? lr.width : 0);
          if (h < 32 || w < 28) small.push(`${desc(e)} ${Math.round(w)}x${Math.round(h)}`);
        }
        const zoom = [];
        for (const e of document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=hidden]), select, textarea')) {
          if (!vis(e) && !e.closest('dialog')) continue; const fs = parseFloat(getComputedStyle(e).fontSize); if (fs < 16) zoom.push(`${desc(e)} ${fs}px`);
        }
        const tiny = new Set();
        for (const e of document.querySelectorAll('body *')) { if (!vis(e) || !e.childNodes.length) continue; const hasText = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()); if (hasText && parseFloat(getComputedStyle(e).fontSize) < 11) tiny.add(desc(e) + ' ' + getComputedStyle(e).fontSize); }
        const meta = document.querySelector('meta[name=viewport]')?.content;
        return { issues, small: [...new Set(small)].slice(0, 15), smallN: small.length, zoom: [...new Set(zoom)].slice(0, 6), zoomN: zoom.length, tiny: [...tiny].slice(0, 5), tinyN: tiny.size, meta };
      });
      await pg.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(()=>{});
      await pg.screenshot({ path: `${OUT}/${d}_${name}.png`, fullPage: true });
      await pg.evaluate(() => scrollTo(0, 0));
      await pg.screenshot({ path: `${OUT}/${d}_${name}_top.png` });
      report.push({ d, name, ...r });
      console.log(`\n== ${d} ${name}  meta=${r.meta}`);
      r.issues.forEach(i => console.log('  ' + i));
      if (r.smallN) console.log(`  SMALL(${r.smallN}): ` + r.small.join(' | '));
      if (r.zoomN) console.log(`  IOS-ZOOM(${r.zoomN}): ` + r.zoom.join(' | '));
      if (r.tinyN) console.log(`  TINY(${r.tinyN}): ` + r.tiny.join(' | '));
    }
    await ctx.close();
  }
  fs.writeFileSync(OUT + '/report.json', JSON.stringify(report, null, 1));
  const bad = report.filter((r) => r.issues.length || (r.d !== 'desk-1440' && r.zoomN));
  console.log(bad.length ? `\nПроблем: ${bad.length} (сторінка × пристрій)` : '\nУсе гаразд: без виходу за край і без збільшення полів на iPhone');
  process.exitCode = bad.length ? 1 : 0;
  await br.close();
})().catch((e) => { console.error(e); process.exit(1); });
