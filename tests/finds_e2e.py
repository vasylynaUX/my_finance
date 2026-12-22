# Наскрізна перевірка «Знахідок» у демо-режимі на телефоні й комп'ютері.
# NEXT_PUBLIC_DEMO=1 npx next dev -p 3123, потім python3 tests/finds_e2e.py
# Відповідь /api/link-preview підмінено: тест не залежить від чужих сайтів.
import asyncio, json, os, sys, urllib.parse
from playwright.async_api import async_playwright

BASE = "http://localhost:3123"
SHOTS = os.environ.get("SHOTS", "/tmp/")
PNG = "data:image/svg+xml," + urllib.parse.quote('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#5B8DEF"/></svg>')
results = []
def ok(name, cond, extra=""):
    results.append(bool(cond)); print(("PASS " if cond else "FAIL ") + name + (f"  [{extra}]" if extra else ""))

INFO = {
    "lliana.example": {"title": "Купити одяг онлайн", "site": "Лляна майстерня", "icon": PNG},
    "khvist.example": {"title": "Хвіст і лапи", "site": "", "icon": ""},
    "slow.example": {"title": "Повільний сайт", "site": "", "icon": PNG},
}
async def preview(route):
    host = urllib.parse.urlparse(urllib.parse.parse_qs(urllib.parse.urlparse(route.request.url).query)["url"][0]).hostname
    if host == "slow.example": await asyncio.sleep(2)
    await route.fulfill(json=INFO.get(host, {"error": "Сайт не віддав сторінку"}))

async def ctx_for(br, errs, **kw):
    c = await br.new_context(color_scheme="dark", locale="uk-UA", timezone_id="Europe/Kyiv", **kw)
    await c.grant_permissions(["clipboard-read", "clipboard-write"], origin=BASE)
    await c.route("**/api/link-preview*", preview)
    await c.route("https://www.google.com/**", lambda r: r.abort())
    await c.route("https://*.example/**", lambda r: r.fulfill(body="<h1>shop</h1>", content_type="text/html"))
    pg = await c.new_page()
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text else None)
    return c, pg

async def copy(pg, t): await pg.evaluate("t => navigator.clipboard.writeText(t)", t)
async def names(pg): return await pg.locator(".fn-name b").all_inner_texts()
async def stored(pg): return json.loads(await pg.evaluate("localStorage.getItem('finds-demo-v1') || '[]'"))

async def phone(br, errs):
    c, pg = await ctx_for(br, errs, viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
    await pg.goto(BASE + "/finds")
    dlg = pg.locator("dialog[open]")
    await pg.get_by_text("Збережи перший сайт").wait_for()
    ok("телефон: у меню активні «Знахідки»", (await pg.locator('.nav a[aria-current="page"]').inner_text()).strip() == "Знахідки")
    add = pg.locator(".fn-add button")

    # Чотири дотики: додати, вставити, тег, зберегти.
    await copy(pg, "Дивись https://lliana.example/?utm_source=ig")
    await add.tap(); await dlg.get_by_role("button", name="Вставити посилання").tap()
    await pg.wait_for_function("document.querySelector('.fn-title')?.value === 'Лляна майстерня'")
    ok("вставлення: на головній береться назва сайту, а не рекламний заголовок", True)
    ok("іконка підтягнулась", await dlg.locator(".fn-ico img").get_attribute("src") == PNG)
    await dlg.get_by_role("button", name="Одяг", exact=True).tap()
    await pg.wait_for_timeout(250)
    await pg.screenshot(path=SHOTS + "finds_phone_form.png")
    box = await dlg.bounding_box()
    ok("діалог притиснутий до низу на всю ширину", abs(box["y"] + box["height"] - 844) < 2 and box["width"] == 390, str(box))
    await dlg.get_by_role("button", name="Зберегти").tap()
    await pg.locator(".toast").wait_for()
    ok("збережено за 4 дотики", await names(pg) == ["Лляна майстерня"])
    ok("позначка «Нове» й тег", "Нове" in await pg.locator(".fn-list li").inner_text() and "Одяг" in await pg.locator(".fn-meta").inner_text())
    t, a = await pg.locator(".toast").bounding_box(), await add.bounding_box()
    ok("повідомлення не закриває кнопку", t["y"] + t["height"] <= a["y"], f"{t} {a}")
    await pg.screenshot(path=SHOTS + "finds_phone_saved.png")

    # Скасувати додавання.
    await add.tap(); await dlg.get_by_label("Адреса сайту").fill("khvist.example")
    await dlg.get_by_role("button", name="Далі").tap()
    await dlg.get_by_label("Що тут купую").fill("Корм і ласощі")
    await dlg.get_by_role("button", name="+ Тег").tap()
    await dlg.get_by_label("Новий тег").fill("Котики")
    await dlg.get_by_role("button", name="Зберегти").tap()
    await pg.get_by_text("Корм і ласощі").wait_for()
    ok("недописаний тег не губиться при збереженні", "Котики" in await pg.locator(".fn-meta").first.inner_text())
    await pg.locator(".toast button", has_text="Скасувати").tap()
    await pg.get_by_text("Корм і ласощі").wait_for(state="detached")
    ok("«Скасувати» прибирає щойно доданий", len(await stored(pg)) == 1)

    # Зберегти, не чекаючи відповіді сайту.
    await add.tap(); await dlg.get_by_label("Адреса сайту").fill("slow.example"); await dlg.get_by_role("button", name="Далі").tap()
    await dlg.get_by_role("button", name="Зберегти").tap()
    await dlg.wait_for(state="detached")
    first = (await names(pg))[0]
    await pg.wait_for_function("document.querySelector('.fn-name b').textContent === 'Повільний сайт'", timeout=6000)
    s = (await stored(pg))[0]
    ok("можна зберегти одразу, назва й іконка допишуться", first == "slow.example" and s["title"] == "Повільний сайт" and s["icon_url"] == PNG, first)

    # Дублікат.
    await copy(pg, "http://www.lliana.example/")
    await add.tap(); await dlg.get_by_role("button", name="Вставити посилання").tap()
    await dlg.get_by_text("Цей сайт уже у списку").wait_for()
    await dlg.get_by_label("Що тут купую").fill("Лляні сорочки, розмір S")
    await dlg.get_by_role("button", name="Зберегти").tap(); await dlg.wait_for(state="detached")
    ok("дублікат відкриває наявний запис", len(await stored(pg)) == 2 and await pg.get_by_text("Лляні сорочки, розмір S").count() == 1)

    # Не адреса, порожньо, заборона буфера.
    await copy(pg, "просто текст"); await add.tap(); await dlg.get_by_role("button", name="Вставити посилання").tap()
    await dlg.get_by_text("не адреса сайту").wait_for(); ok("у буфері не адреса — підказка", True)
    await pg.evaluate("() => { navigator.clipboard.readText = () => Promise.reject(new Error('no')); }")
    await dlg.get_by_role("button", name="Вставити посилання").tap()
    await dlg.get_by_text("Браузер не дав вставити").wait_for()
    ok("без доступу до буфера курсор у полі", await pg.evaluate("document.activeElement.getAttribute('aria-label')") == "Адреса сайту")
    await pg.keyboard.press("Escape"); await dlg.wait_for(state="detached")

    # «Поділитися»: Android і iPhone.
    await pg.goto(BASE + "/finds?title=Shop&text=" + urllib.parse.quote("Магазин https://khvist.example/a?x=1&y=2"))
    await pg.wait_for_function("document.querySelector('.fn-title')?.value === 'Хвіст і лапи'")
    ok("Android: форма одразу із сайтом, адреса сторінки чиста", pg.url == BASE + "/finds", pg.url)
    await dlg.get_by_role("button", name="Тварини", exact=True).tap()
    await dlg.get_by_role("button", name="Зберегти").tap(); await dlg.wait_for(state="detached")
    ok("збережено повну адресу", (await stored(pg))[0]["url"] == "https://khvist.example/a?x=1&y=2")
    await pg.reload(); await pg.locator(".fn-list").wait_for(); await pg.wait_for_timeout(300)
    ok("після оновлення форма не відкривається знову", await dlg.count() == 0)
    await pg.evaluate("location.hash = '#https://new.example/b?q=1&w=2'")
    await dlg.get_by_label("Назва сайту").wait_for()
    ok("iPhone: адреса після #, також на вже відкритій сторінці", await dlg.get_by_label("Назва сайту").input_value() == "new.example" and pg.url == BASE + "/finds")
    await pg.wait_for_timeout(300)
    ok("сайт не відповів — кольорова літера й адреса", (await dlg.locator(".fn-ico").inner_text()) == "N")
    await dlg.get_by_role("button", name="Закрити").tap()

    # Клавіатура: діалог піднімається, «Зберегти» видно.
    await add.tap(); await dlg.get_by_label("Адреса сайту").fill("new.example"); await dlg.get_by_role("button", name="Далі").tap()
    await pg.evaluate("""() => { Object.defineProperty(visualViewport, 'height', { value: innerHeight - 336, configurable: true }); visualViewport.dispatchEvent(new Event('resize')); }""")
    await pg.wait_for_timeout(300)
    b = await dlg.get_by_role("button", name="Зберегти").bounding_box(); h = await dlg.bounding_box()
    ok("над клавіатурою видно і верх, і «Зберегти»", b["y"] + b["height"] <= 844 - 336 and h["y"] >= 0, f"{h} {b}")
    await pg.screenshot(path=SHOTS + "finds_phone_kb.png")
    await dlg.get_by_role("button", name="Закрити").tap()

    await pg.get_by_role("button", name="Як зберігати через").tap()
    await dlg.get_by_text("Швидкі команди").wait_for()
    ok("інструкція для iPhone з адресою", "/finds#" in await dlg.locator("code").inner_text())
    await pg.wait_for_timeout(250); await pg.screenshot(path=SHOTS + "finds_phone_help.png")
    await dlg.get_by_role("button", name="Android").tap()
    ok("інструкція для Android", await dlg.get_by_text("Додати на головний екран").count() == 1)
    await c.close()

async def desktop(br, errs):
    c, pg = await ctx_for(br, errs, viewport={"width": 1440, "height": 900})
    await pg.goto(BASE + "/finds")
    seed = [
        dict(id="a", url="https://kurs.example/", title="Школа ілюстрації", icon_url="", note="Новий набір 20 січня", tags=["Курси"], opened_at=None, created_at="2026-12-20T10:00:00Z"),
        dict(id="b", url="https://detali.example/", title="Дім у деталях", icon_url=PNG, note="Керамічні вази", tags=["Декор"], opened_at=None, created_at="2026-12-19T10:00:00Z"),
        dict(id="c", url="https://ton.example/", title="Тон <b>і</b> колір", icon_url="", note="", tags=["Косметика", "Декор"], opened_at="2026-12-19T10:00:00Z", created_at="2025-11-28T10:00:00Z"),
        dict(id="d", url="javascript:alert(1)", title="Погана адреса", icon_url="javascript:alert(1)", note="", tags=[], opened_at="2026-12-19T10:00:00Z", created_at="2025-11-27T10:00:00Z"),
    ]
    await pg.evaluate("s => localStorage.setItem('finds-demo-v1', JSON.stringify(s))", seed)
    await pg.reload(); await pg.locator(".fn-list").wait_for()
    dlg = pg.locator("dialog[open]")
    await pg.screenshot(path=SHOTS + "finds_desktop.png")
    chip = lambda n: pg.locator(".fn-filters").get_by_role("button", name=n)
    ok("комп'ютер: лічильник", "4 сайти · 2 нові" in await pg.locator(".page-title").inner_text())
    ok("назва показується текстом, не розміткою", "Тон <b>і</b> колір" in await names(pg))
    ok("небезпечна адреса не стає посиланням", not (await pg.locator(".fn-list a").nth(3).get_attribute("href")))
    await chip("Декор 2").click(); ok("фільтр за тегом", len(await names(pg)) == 2)
    await chip("Нові 2").click(); ok("тег і «Нові» разом", await names(pg) == ["Дім у деталях"])
    await chip("Усі").click(); ok("«Усі» скидає", len(await names(pg)) == 4)
    await pg.get_by_label("Пошук", exact=True).fill("ВАЗИ"); ok("пошук за описом", await names(pg) == ["Дім у деталях"])
    await pg.get_by_label("Пошук", exact=True).fill("нема такого")
    await pg.get_by_role("button", name="Показати всі").click(); ok("порожній пошук скидається", len(await names(pg)) == 4)

    async with c.expect_page() as pop: await pg.get_by_role("link", name="Школа ілюстрації").click()
    p2 = await pop.value
    ok("сайт відкривається в новій вкладці", p2.url == "https://kurs.example/" and await p2.evaluate("window.opener") is None, p2.url); await p2.close()
    await chip("Нові 1").wait_for(); ok("після відкриття вже не «Нове»", (await stored(pg))[0]["opened_at"] is not None)

    await pg.get_by_role("button", name="Змінити: Дім у деталях").click()
    await dlg.get_by_label("Назва сайту").fill("Дім"); await dlg.get_by_role("button", name="Декор", exact=True).click()
    await dlg.get_by_role("button", name="+ Тег").click(); await dlg.get_by_label("Новий тег").fill("косметика"); await pg.keyboard.press("Enter")
    ok("однаковий тег з іншим регістром не дублюється", await dlg.locator(".fn-chip[aria-pressed=true]").all_inner_texts() == ["Косметика"])
    await dlg.get_by_role("button", name="+ Тег").click(); await dlg.get_by_label("Новий тег").fill("x"); await pg.keyboard.press("Escape")
    ok("Escape закриває лише поле тегу", await dlg.count() == 1)
    await dlg.get_by_role("button", name="Зберегти").click(); await dlg.wait_for(state="detached")
    s = next(x for x in await stored(pg) if x["id"] == "b")
    ok("зміни збережено", s["title"] == "Дім" and s["tags"] == ["Косметика"], str(s))

    before = await names(pg)
    await pg.get_by_role("button", name="Змінити: Дім").click(); await dlg.get_by_role("button", name="Видалити").click(); await dlg.wait_for(state="detached")
    ok("видалено", "Дім" not in await names(pg) and len(await stored(pg)) == 3)
    await pg.locator(".toast button", has_text="Повернути").click(); await pg.get_by_text("Сайт повернуто").wait_for()
    ok("повернуто на те саме місце", await names(pg) == before and len(await stored(pg)) == 4)

    await pg.get_by_role("button", name="Додати сайт").first.click()
    await copy(pg, "https://new.example/x"); await dlg.get_by_label("Адреса сайту").focus(); await pg.keyboard.press("Control+V")
    await dlg.get_by_label("Назва сайту").wait_for(); ok("Ctrl+V у полі одразу веде далі", True)
    await pg.wait_for_timeout(300); await pg.screenshot(path=SHOTS + "finds_desktop_form.png")
    await dlg.get_by_role("button", name="Зберегти").click(); await dlg.wait_for(state="detached")
    await pg.reload(); await pg.locator(".fn-list").wait_for()
    ok("після перезавантаження все на місці", len(await names(pg)) == 5)
    r = await c.request.get(BASE + "/manifest.webmanifest"); m = await r.json()
    ok("маніфест: «Поділитися» та іконки", m["share_target"]["action"] == "/finds" and all([(await c.request.get(BASE + i["src"])).ok for i in m["icons"]]))
    await c.close()

async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        errs = []
        await asyncio.gather(phone(br, errs), desktop(br, errs))
        ok("без помилок у консолі", not errs, "; ".join(errs)[:600])
        await br.close()
    print(f"\n{sum(results)}/{len(results)}")
    sys.exit(0 if all(results) else 1)
asyncio.run(main())
