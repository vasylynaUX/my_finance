# Наскрізна перевірка «Запасів» у демо-режимі на iPhone, Android, планшеті й комп'ютері; «сьогодні» — 26 грудня 2026.
# NEXT_PUBLIC_DEMO=1 npx next dev -p 3123, потім python3 tests/supplies_e2e.py (вибірково: DEVS=iphone,desktop)
import asyncio, json, os, sys, datetime
from playwright.async_api import async_playwright

BASE = os.environ.get("BASE", "http://localhost:3123")
SHOTS = os.environ.get("SHOTS", "/tmp/supplies/")
os.makedirs(SHOTS, exist_ok=True)
results = []
DEVICES = {
    "iphone": dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2),
    "iphone-se": dict(viewport={"width": 375, "height": 667}, is_mobile=True, has_touch=True, device_scale_factor=2),
    "android": dict(viewport={"width": 360, "height": 780}, is_mobile=True, has_touch=True, device_scale_factor=2),
    "tablet": dict(viewport={"width": 768, "height": 1024}, is_mobile=True, has_touch=True, device_scale_factor=2),
    "tablet-wide": dict(viewport={"width": 1024, "height": 768}, is_mobile=True, has_touch=True, device_scale_factor=2),
    "desktop": dict(viewport={"width": 1440, "height": 900}),
}
DAY = "2026-01-01T00:00:00Z"
def sup(id, name, **x):
    return {"id": id, "name": name, "size": "", "price": None, "tags": [], "shelf_months": None, "guess_days": None, "spares": 0,
            "remind_days": 7, "category_id": None, "paused": False, "hint": None, "created_at": DAY, **x}
def pk(id, s, opened, finished=None, price=None, label=""):
    return {"id": id, "supply_id": s, "label": label, "opened_on": opened, "finished_on": finished, "price": price, "created_at": DAY}
SEED = {
    "supplies": [
        sup("dog", "Корм для собаки", size="12 кг", price=2450, tags=["Собака"]),
        sup("cat", "Вологий корм для котів", size="24 паучі", price=720, tags=["Коти"], spares=1),
        sup("cream", "Крем для обличчя", size="50 мл", price=890, tags=["Косметика", "Догляд"], shelf_months=6, guess_days=300),
        sup("shampoo", "Шампунь із дуже довгою назвою для фарбованого волосся", tags=["Косметика"]),
        sup("litter", "Наповнювач", size="10 л", price=300, tags=["Коти"]),
    ],
    "packs": [
        pk("d1", "dog", "2026-09-04", "2026-10-05", 2300), pk("d2", "dog", "2026-10-06", "2026-11-04", 2400), pk("d3", "dog", "2026-11-05", "2026-12-02", 2450),
        pk("d4", "dog", "2026-12-03", None, 2450),
        pk("c1", "cat", "2026-11-20", "2026-12-13", 700), pk("c2", "cat", "2026-12-14", None, 720, "Лосось"), pk("c3", "cat", "2026-12-20", None, 720, "Курка"),
        pk("k1", "cream", "2026-10-10"), pk("s1", "shampoo", "2026-12-10"), pk("l1", "litter", "2026-11-20", "2026-12-24", 300),
    ],
}

async def run(br, dev):
    def ok(name, cond, extra=""):
        results.append(bool(cond))
        if not cond or os.environ.get("V"): print(("PASS " if cond else "FAIL ") + f"{dev}: {name}" + (f"  [{extra}]" if extra or not cond else ""))
    c = await br.new_context(color_scheme="dark", locale="uk-UA", timezone_id="Europe/Kyiv", **DEVICES[dev])
    pg = await c.new_page()
    pg.set_default_timeout(8000)
    await pg.clock.set_fixed_time(datetime.datetime(2026, 12, 26, 12, 0))
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    touch = DEVICES[dev].get("has_touch")
    phone = DEVICES[dev]["viewport"]["width"] <= 760
    async def hit(loc): await (loc.tap() if touch else loc.click())
    dlg = pg.locator("dialog[open]")
    toast = pg.locator(".toast")
    btn = lambda name, root=pg, exact=True: root.get_by_role("button", name=name, exact=exact)
    async def data(): return json.loads(await pg.evaluate("localStorage.getItem('supplies-demo-v1') || '{\"supplies\":[],\"packs\":[]}'"))
    async def S(name): return next((s for s in (await data())["supplies"] if s["name"] == name), None)
    async def P(sid): return [p for p in (await data())["packs"] if p["supply_id"] == sid]
    async def shot(n):
        await pg.add_style_tag(content="nextjs-portal{display:none!important}")
        await pg.wait_for_timeout(250); await pg.screenshot(path=f"{SHOTS}{dev}_{n}.png", full_page=not await dlg.count())
    async def fits(where):
        r = await pg.evaluate("""() => { const W = innerWidth, out = [];
          if (document.documentElement.scrollWidth > W + 1) out.push('page ' + document.documentElement.scrollWidth);
          const root = document.querySelector('dialog[open]');
          if (root && root.scrollWidth > root.clientWidth + 1) out.push('dialog ' + root.scrollWidth);
          for (const b of (root ?? document).querySelectorAll('button, input, select, b, small, span')) { const r = b.getBoundingClientRect(); if (!r.width) continue;
            let p = b.parentElement, sc = false; for (; p && p !== document.body; p = p.parentElement) if (/(auto|scroll|hidden)/.test(getComputedStyle(p).overflowX) && p.tagName !== 'DIALOG') sc = true;
            if (!sc && (r.right > W + 1 || r.left < -1)) out.push(b.textContent.slice(0, 20)); }
          for (const b of (root ?? document.querySelector('main.supplies, .sp-hint')).querySelectorAll('.btn, .sp-pill, .sp-tag, .sp-addtag, .sp-fbtn')) { const r = b.getBoundingClientRect(); if (r.width && r.height < 40) out.push('small ' + b.textContent + r.height); if (b.scrollWidth > b.clientWidth + 2) out.push('cut ' + b.textContent); }
          return out; }""")
        ok(f"{where}: усе вміщається", not r, str(r[:6]))
    sec = lambda n: pg.locator(f'section.sp-sec[aria-label="{n}"]')
    names = lambda n: sec(n).locator(".sp-name").all_inner_texts()
    row = lambda n: pg.locator(".sp-row", has=pg.get_by_role("button", name=n, exact=True))
    async def undo(label="Скасувати"): await hit(toast.get_by_role("button", name=label))
    async def closed(): await dlg.wait_for(state="detached")

    # ——— Порожній стан і перша річ
    await pg.goto(BASE + "/finance/supplies")
    await pg.get_by_text("Дізнайтеся, на скільки вистачає").wait_for()
    ok("вкладка «Запаси» активна", (await pg.locator('.seg.tabs a[aria-current="page"]').inner_text()).strip() == "Запаси")
    tabs = await pg.evaluate("""() => { const n = document.querySelector('.seg.tabs'); return [n.children.length, n.scrollWidth - n.clientWidth, Math.max(...[...n.children].map(a => a.scrollWidth - a.clientWidth))] }""")
    ok("п'ять вкладок видно без прокрутки", tabs[0] == 5 and tabs[1] <= 0 and tabs[2] <= 0, str(tabs))
    await fits("порожній стан"); await shot("empty")
    await hit(btn("Корм для котів")); await dlg.wait_for()
    ok("заготовка вписала назву й тег", await dlg.get_by_label("Що це").input_value() == "Корм для котів" and await dlg.locator(".sp-tag").all_inner_texts() == ["Коти"])
    await hit(dlg.get_by_role("button", name="Скасувати")); await closed()

    await hit(btn("Додати свою річ")); await dlg.wait_for()
    save = dlg.get_by_role("button", name="Зберегти")
    ok("без назви зберегти не можна", await save.is_disabled())
    await dlg.get_by_label("Що це").fill("  Крем для рук ")
    ok("обов'язкова лише назва", await save.is_enabled())
    ok("дата за замовчуванням — сьогодні", await dlg.get_by_label("Коли відкрито").input_value() == "2026-12-26")
    await hit(dlg.get_by_role("button", name="Додати тег"))
    pop = dlg.locator(".sp-pop"); await pop.wait_for()
    await pop.get_by_role("textbox").fill("Для   дому"); await fits("вікно тегу"); await shot("addtag")
    await hit(pop.get_by_role("button", name="Створити тег «Для дому»")); await pop.wait_for(state="detached")
    await hit(dlg.get_by_role("button", name="Додати тег")); await pop.get_by_role("textbox").fill("руки"); await pg.keyboard.press("Enter")
    ok("новий тег кнопкою і клавішею Enter", await dlg.locator(".sp-tag").all_inner_texts() == ["Для дому", "руки"])
    await hit(dlg.get_by_role("button", name="Додати тег")); await pop.get_by_role("textbox").fill("РУКИ")
    ok("той самий тег удруге не створюється", await pop.get_by_text("Створити тег").count() == 0)
    await pg.keyboard.press("Escape"); await pop.wait_for(state="detached")
    ok("Escape закриває лише список тегів", await dlg.count() == 1)
    await hit(dlg.get_by_role("button", name="Прибрати тег руки"))
    await dlg.get_by_label("Ціна, ₴").fill("абв"); ok("неправильна ціна не зберігається", await save.is_disabled())
    await dlg.get_by_label("Ціна, ₴").fill("1 249,50")
    await dlg.get_by_label("Коли відкрито").fill("2027-01-05"); ok("дата з майбутнього не зберігається", await save.is_disabled())
    await dlg.get_by_label("Коли відкрито").fill("2026-12-20")
    await dlg.get_by_label("Запасних удома").fill("-1"); ok("від'ємна кількість не зберігається", await save.is_disabled())
    await dlg.get_by_label("Запасних удома").fill("0")
    await dlg.get_by_label("Приблизно вистачає").fill("60"); await hit(dlg.get_by_role("button", name="6 міс.", exact=True))
    await dlg.get_by_label("Об’єм або вага").fill("75 мл")
    await fits("форма"); await shot("form")
    await hit(save); await closed()
    s = await S("Крем для рук"); p = await P(s["id"])
    ok("річ збережено з усіма полями", s and (s["price"], s["size"], s["tags"], s["shelf_months"], s["guess_days"], s["remind_days"]) == (1249.5, "75 мл", ["Для дому"], 6, 60, 7), str(s))
    ok("перша упаковка", len(p) == 1 and p[0]["opened_on"] == "2026-12-20" and p[0]["price"] == 1249.5)
    ok("прогноз видно", "17 лютого" in await row("Крем для рук").inner_text(), await row("Крем для рук").inner_text())
    await undo(); await pg.get_by_text("Дізнайтеся, на скільки вистачає").wait_for()
    ok("додавання скасовано", (await data())["supplies"] == [])

    # ——— Заповнений список
    await pg.evaluate("d => localStorage.setItem('supplies-demo-v1', JSON.stringify(d))", SEED); await pg.reload()
    await sec("Час купити").wait_for()
    ok("секції", (await names("Час купити"), await names("Ще вистачає"), await names("Перша упаковка")) ==
       (["Наповнювач", "Корм для собаки"], ["Вологий корм для котів", "Крем для обличчя"], [SEED["supplies"][3]["name"]]),
       str([await names(x) for x in ("Час купити", "Ще вистачає", "Перша упаковка")]))
    t = " ".join((await row("Корм для собаки").inner_text()).split()); ok("рядок: день, залишок, дата", "24-й день з 30" in t and "6 днів" in t and "1 січня" in t and "зазвичай 30 днів" in t, t)
    t = await row("Вологий корм для котів").inner_text(); ok("дві відкриті упаковки й запасна", "Лосось" in t and "Курка" in t and "є запасні: 1, не купувати" in t, t)
    ok("строк після відкриття", "Далі мине строк після відкриття" in await row("Крем для обличчя").inner_text())
    t = await pg.locator(".sp-tiles .tile").first.inner_text(); ok("плитка періоду: сума", "2 750" in t.replace("\xa0", " "), t)
    await fits("список"); await shot("list")

    # ——— Фільтр
    await hit(btn("Фільтр за тегами")); await dlg.wait_for()
    ok("у фільтрі всі теги", sorted(await dlg.locator(".sp-opts label > span").all_inner_texts()) == sorted(["Собака", "Коти", "Косметика", "Догляд"]))
    await dlg.get_by_label("Знайти тег").fill("кос"); ok("пошук тегу", await dlg.locator(".sp-opts label").count() == 1)
    await hit(dlg.locator(".sp-opts label")); await dlg.get_by_label("Знайти тег").fill("")
    await hit(dlg.locator(".sp-opts label", has_text="Собака"))
    ok("лічильник: будь-який із тегів", await dlg.get_by_role("button", name="Показати 3 речі").count() == 1)
    await fits("фільтр"); await shot("filter")
    await hit(dlg.get_by_role("button", name="Показати 3 речі")); await closed()
    ok("список відфільтровано", await pg.locator(".sp-row").count() == 3 and await pg.locator(".sp-picked .sp-tag").count() == 2)
    await pg.reload(); await sec("Час купити").wait_for()
    ok("вибір тегів пережив перезавантаження", await pg.locator(".sp-row").count() == 3)
    await hit(btn("Прибрати тег Косметика")); ok("хрестик прибирає тег", await pg.locator(".sp-row").count() == 1)
    await hit(btn("Усі")); ok("«Усі» скидає", await pg.locator(".sp-row").count() == 5 and await pg.locator(".sp-picked .sp-tag").count() == 0)

    # ——— Закінчилось → відкрити нову
    await hit(btn("Закінчилось: Корм для собаки")); await dlg.wait_for()
    t = await dlg.locator('[role="status"]').inner_text(); ok("вистачило на…", "24 дні" in t and "на 6 днів менше, ніж зазвичай" in t, t)
    await hit(dlg.get_by_role("button", name="Вчора")); ok("вчора — на день менше", "23 дні" in await dlg.locator('[role="status"]').inner_text())
    await hit(dlg.get_by_role("button", name="Інша дата")); await dlg.get_by_label("Останній день").fill("2026-12-01")
    ok("дата до відкриття не приймається", await dlg.get_by_role("button", name="Зберегти").is_disabled())
    await hit(dlg.get_by_role("button", name="Вчора")); await fits("закінчилось"); await shot("finish")
    await hit(dlg.get_by_role("button", name="Зберегти")); await closed()
    ps = await P("dog"); ok("стара закрита вчора, нова від сьогодні", next(p for p in ps if p["id"] == "d4")["finished_on"] == "2026-12-25" and [p["opened_on"] for p in ps if not p["finished_on"]] == ["2026-12-26"], str(ps))
    await undo(); await pg.wait_for_function("JSON.parse(localStorage['supplies-demo-v1']).packs.length === 10")
    await pg.wait_for_function("JSON.parse(localStorage['supplies-demo-v1']).packs.find(p => p.id === 'd4').finished_on === null")
    ok("скасування повернуло все як було", (await data())["packs"] == SEED["packs"])

    # кілька упаковок: закінчилась обрана, запасна не чіпається
    await hit(btn("Закінчилось: Вологий корм для котів")); await dlg.wait_for()
    await hit(dlg.locator("label", has_text="Курка")); await hit(dlg.locator("label", has_text="Нової ще немає")); await hit(dlg.get_by_role("button", name="Зберегти")); await closed()
    ps = {p["id"]: p for p in await P("cat")}; ok("закінчилась саме обрана", ps["c3"]["finished_on"] == "2026-12-26" and not ps["c2"]["finished_on"] and (await S("Вологий корм для котів"))["spares"] == 1)
    await hit(btn("Закінчилось: Вологий корм для котів")); await dlg.wait_for(); await hit(dlg.get_by_role("button", name="Зберегти")); await closed()
    ok("нову взято із запасних", (await S("Вологий корм для котів"))["spares"] == 0)

    # «Поки не купуватиму»
    await hit(btn("Закінчилось: Крем для обличчя")); await dlg.wait_for(); await hit(dlg.locator("label", has_text="Поки не купуватиму")); await hit(dlg.get_by_role("button", name="Зберегти")); await closed()
    ok("без підказок і в розділі «Не відкрито»", await names("Не відкрито") == ["Крем для обличчя"])
    await hit(btn("Відкрити нову: Крем для обличчя")); await dlg.wait_for(); await fits("відкрити нову"); await hit(dlg.get_by_role("button", name="Зберегти")); await closed()
    ok("відкрили — підказки знову працюють", (await S("Крем для обличчя"))["paused"] is False)

    # ——— Картка речі та історія
    await hit(btn("Корм для собаки")); await dlg.wait_for()
    t = await dlg.inner_text(); ok("картка: строк, темп, 4 рядки", "30 днів" in t and "Почало закінчуватися швидше: 32, 30, а потім 28 днів" in t and await dlg.locator(".sp-hist li").count() == 4, t)
    await fits("картка"); await shot("item")
    await hit(dlg.locator(".sp-hist li button").nth(1)); await dlg.get_by_label("Коли закінчилось").wait_for()
    await dlg.get_by_label("Коли закінчилось").fill("2026-11-01"); ok("закінчилось до відкриття — не можна", await dlg.get_by_role("button", name="Зберегти").is_disabled())
    await dlg.get_by_label("Коли закінчилось").fill("2026-12-01"); await dlg.get_by_label("Ціна, ₴").fill("2500"); await fits("упаковка")
    await hit(dlg.get_by_role("button", name="Зберегти")); await dlg.locator(".sp-hist").wait_for()
    p = next(p for p in await P("dog") if p["id"] == "d3"); ok("дату й ціну виправлено", (p["finished_on"], p["price"]) == ("2026-12-01", 2500))
    await hit(dlg.locator(".sp-hist li button").nth(2)); await hit(dlg.get_by_role("button", name="Видалити")); await hit(dlg.get_by_role("button", name="Так, видалити")); await dlg.locator(".sp-hist").wait_for()
    ok("упаковку видалено", len(await P("dog")) == 3)
    await hit(dlg.get_by_role("button", name="Закрити")); await closed(); await undo("Повернути"); await pg.wait_for_function("JSON.parse(localStorage['supplies-demo-v1']).packs.some(p => p.id === 'd2')")
    ok("упаковку повернуто", len(await P("dog")) == 4)

    # ——— Меню: змінити, ще одна, видалити
    await hit(btn("Інші дії: Наповнювач")); await hit(pg.get_by_role("menuitem", name="Змінити")); await dlg.wait_for()
    ok("у зміні немає дати відкриття", await dlg.get_by_label("Коли відкрито").count() == 0)
    await dlg.get_by_label("Що це").fill("Наповнювач деревний"); await hit(dlg.get_by_role("button", name="Зберегти")); await closed()
    ok("назву змінено", bool(await S("Наповнювач деревний")))
    await hit(btn("Інші дії: Корм для собаки")); await hit(pg.get_by_role("menuitem", name="Відкрити ще одну")); await dlg.wait_for()
    await dlg.get_by_label("Смак або вид").fill("Ягня"); await hit(dlg.get_by_role("button", name="Зберегти")); await closed()
    ok("дві упаковки одночасно", len([p for p in await P("dog") if not p["finished_on"]]) == 2)
    await undo(); await pg.wait_for_function("!localStorage['supplies-demo-v1'].includes('Ягня')")
    before = await data()
    await hit(btn("Інші дії: Корм для собаки")); await hit(pg.get_by_role("menuitem", name="Видалити з історією")); await toast.wait_for()
    ok("видалено з усією історією", await S("Корм для собаки") is None and await P("dog") == [])
    await undo("Повернути"); await pg.wait_for_function("localStorage['supplies-demo-v1'].includes('Корм для собаки')")
    after = await data(); key = lambda x: x["id"]
    ok("повернуто з усією історією", sorted(before["packs"], key=key) == sorted(after["packs"], key=key) and len(after["supplies"]) == 5)

    # ——— Підказка в «Плані»
    await pg.evaluate("""d => { localStorage.setItem('supplies-demo-v1', JSON.stringify(d)); localStorage.removeItem('budget-demo-v2'); }""", SEED)
    await pg.goto(BASE + "/finance/plan")
    await hit(btn("Маю тварин", exact=False)); await hit(btn("Додати 13 витрат"))
    hint = pg.locator(".sp-hint"); await hint.wait_for()
    ok("підказка: дві речі", await hint.locator("li").count() == 2, await hint.inner_text())
    dog = hint.locator("li", has_text="Корм для собаки")
    ok("підказка каже, до коли вистачить", "Вистачить до 1 січня." in await dog.inner_text(), await dog.inner_text())
    await hit(dog.get_by_role("button", name="Не зараз")); await dog.wait_for(state="detached")
    await undo("Повернути"); await dog.wait_for(); ok("«Не зараз» можна повернути", True)
    await hit(dog.get_by_role("button", name="Додати в план")); await dlg.wait_for()
    sel = dlg.get_by_label("Витрата в «Плані»"); opts = await sel.locator("option").all_inner_texts()
    ok("список витрат для вибору", len(opts) > 1, str(opts))
    if len(opts) > 1:
        cat = "Тварини"; await sel.select_option(label=cat)
        await fits("вибір витрати"); await shot("ask"); await hit(dlg.get_by_role("button", name="Додати", exact=True)); await closed(); await dog.wait_for(state="detached")
        inp = pg.get_by_label(f"План: {cat}", exact=True)
        ok("сума з'явилась у «Плані»", (await inp.input_value()).replace("\xa0", "").replace(" ", "") == "2450", await inp.input_value())
        await shot("plan")
        await undo(); await dog.wait_for()
        ok("скасування прибрало суму", await inp.count() == 0 or (await inp.input_value()) in ("", "0"))
        ok("витрату запам'ятали", await dog.get_by_role("button", name=f"Додати в «{cat}»").count() == 1)
        await fits("план із підказкою"); await shot("planhint")
        await hit(dog.get_by_role("button", name=f"Додати в «{cat}»")); await dog.wait_for(state="detached")
        ok("натиснули з наявною сумою", (await inp.input_value()).replace("\xa0", "").replace(" ", "") == "2450")
        await pg.reload(); await hint.wait_for(); ok("вдруге не нагадує", await hint.locator("li").count() == 1)
        await hit(hint.get_by_role("link", name="Відкрити «Запаси»")); await sec("Час купити").wait_for()
        ok("у «Запасах» видно, що вже в плані", "уже в плані" in await row("Корм для собаки").inner_text())
    await hit(btn("Додати річ")); await dlg.wait_for(); await dlg.get_by_label("Що це").fill("Корм для папуги")
    ok("витрату підказано за назвою", await dlg.locator("#sp-cat option:checked").inner_text() == "Тварини")
    ok("без помилок у консолі", not errs, "; ".join(errs)[:600])
    await c.close()

async def main():
    only = os.environ.get("DEVS", ",".join(DEVICES)).split(",")
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        gate = asyncio.Semaphore(3)
        async def one(d):
            async with gate:
                try: await run(br, d)
                except Exception as e: results.append(False); print(f"FAIL {d}: зупинився — {type(e).__name__} {str(e)[:500]} at line {e.__traceback__.tb_next.tb_lineno if e.__traceback__.tb_next else ''}")
        await asyncio.gather(*[one(d) for d in only])
        await br.close()
    print(f"\n{sum(results)}/{len(results)}")
    sys.exit(0 if all(results) else 1)
asyncio.run(main())
