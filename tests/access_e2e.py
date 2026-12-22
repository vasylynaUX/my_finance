"""Запрошення, порожній старт, новий пароль, архів і видалення акаунта. Потрібні fake_supabase.mjs і сайт, налаштований на нього (див. README)."""
import asyncio, io, json, os, re, sys, urllib.request, zipfile
from playwright.async_api import async_playwright

BASE = os.environ.get("BASE", "http://localhost:3200")
FAKE = os.environ.get("FAKE", "http://127.0.0.1:54999")
SHOTS = os.environ.get("SHOTS")
fails = []

def ok(name, cond, extra=""):
    print("PASS" if cond else "FAIL", name, "" if cond else extra)
    if not cond: fails.append(name)

def fake(path, body=None):
    r = urllib.request.Request(FAKE + path, json.dumps(body).encode() if body is not None else None, {"content-type": "application/json"})
    return json.load(urllib.request.urlopen(r))

async def login(pg, email, pw):
    await pg.goto(BASE + "/login")
    await pg.get_by_label("Пошта").fill(email)
    await pg.get_by_label("Пароль").fill(pw)
    await pg.get_by_role("button", name="Увійти").click()
    await pg.wait_for_url("**/finance/plan")

async def shot(pg, name):
    if SHOTS: await pg.screenshot(path=f"{SHOTS}/{name}.png")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get("CHROME") or None)
        new = lambda **k: b.new_context(viewport={"width": 1280, "height": 860}, device_scale_factor=2, **k)
        octx, gctx = await new(), await new()
        for c in (octx, gctx): c.set_default_timeout(12000)
        o, g = await octx.new_page(), await gctx.new_page()

        r = await gctx.request.get(BASE + "/api/access", max_redirects=0)
        ok("без входу керування закрите", r.status in (307, 401), str(r.status))
        await g.goto(BASE + "/account"); ok("без входу «Акаунт» веде на вхід", "/login" in g.url, g.url)

        await login(o, "owner@example.com", "owner-pass-1")
        await o.goto(BASE + "/account")
        await o.get_by_role("link", name="Керувати доступом").click()
        await o.get_by_label("Для кого запрошення").fill("Оля")
        await o.get_by_role("button", name="Створити посилання").click()
        link = await o.get_by_label("Посилання", exact=True).input_value()
        await o.get_by_text("Ще не використані").wait_for()
        ok("у базі лише хеш посилання", link.rsplit("/", 1)[1] not in json.dumps(fake("/_state")))
        await shot(o, "access-owner")

        await g.goto(link)
        await g.get_by_label("Пошта").fill("owner@example.com")
        await g.get_by_label("Новий пароль").fill("olia-pass-1")
        await shot(g, "invite")
        token = link.rsplit("/", 1)[1]
        r = await gctx.request.post(BASE + "/api/access/accept", data={"token": token, "email": "o@e.com", "password": "olia-pass-1"})
        ok("без згоди акаунт не створюється", r.status == 400 and len(fake("/_state")["users"]) == 1, str(r.status))
        await g.get_by_role("checkbox").check()
        await g.get_by_role("button", name="Створити й увійти").click()
        await g.get_by_text("Користувач із такою поштою вже є").wait_for()
        await g.get_by_label("Пошта").fill("Olia@example.com")
        await g.get_by_role("button", name="Створити й увійти").click()
        await g.wait_for_url("**/finance/plan")
        await g.get_by_text("Зберіть свій список витрат").wait_for()
        ok("після помилки посилання лишилося дійсним, порожній старт", True)
        ok("чужих даних не видно", "Таємна" not in await g.content())
        await shot(g, "new-user")
        st = fake("/_state"); olia = next(u for u in st["users"] if u["email"] == "olia@example.com")
        ok("витрат немає", not [c for c in st["db"]["categories"] if c["user_id"] == olia["id"]])
        ok("період — календарний місяць", [s["period_rules"][0]["kind"] for s in st["db"]["user_settings"]] == ["month"])
        ok("час згоди записано", "privacy_accepted_at" in olia["app_metadata"])
        await g.get_by_role("button", name="Маю авто").click()
        await g.get_by_role("button", name="Додати 14 витрат").click()
        await g.get_by_text("План на період").wait_for(); await g.wait_for_timeout(800)
        st = fake("/_state")
        mine = lambda t: [c for c in st["db"].get(t, []) if c["user_id"] == olia["id"]]
        ok("вибраний набір записано в її акаунт", len(mine("categories")) == 14 and "Пальне" in [c["name"] for c in mine("categories")], str(len(mine("categories"))))
        await g.reload(); await g.get_by_text("План на період").wait_for()
        ok("після перезавантаження набір на місці", await g.locator("tr[data-item]").count() == 14, str(await g.locator("tr[data-item]").count()))
        ok("використане посилання видалено", st["db"]["access_links"] == [])
        for m in ("get", "post", "delete"):
            r = await getattr(gctx.request, m)(BASE + "/api/access", **({} if m == "get" else {"data": {"action": "invite"}}))
            ok(f"гостя не пускає керування ({m})", r.status == 403, str(r.status))
        r = await gctx.request.post(BASE + "/api/access/accept", data={"token": token, "email": "x@e.com", "password": "olia-pass-1", "agree": True})
        ok("посилання одноразове", r.status == 410, str(r.status))

        # Архів
        fake("/_photo", {"uid": olia["id"]})
        await g.goto(BASE + "/account")
        async with g.expect_download() as d: await g.get_by_role("button", name="Завантажити мої дані").click()
        z = zipfile.ZipFile(io.BytesIO(open(await (await d.value).path(), "rb").read()))
        ok("архів цілий", z.testzip() is None and z.read("фото/moodboard/a.webp") == b"PHOTO" and "таблиці/категорії.csv" in z.namelist(), str(z.namelist()))
        ok("в архіві лише своє", "Таємна" not in z.read("data.json").decode() and len(json.loads(z.read("data.json"))["tables"]["groups"]) == 6)
        await shot(g, "account")

        # Новий пароль: посилання від власниці
        await o.reload()
        await o.get_by_role("button", name="Новий пароль для olia@example.com").click()
        await o.get_by_role("heading", name="Новий пароль для olia@example.com").wait_for()
        link = await o.get_by_label("Посилання", exact=True).input_value()
        r3 = await new(); q = await r3.new_page()
        await q.goto(link)
        ok("посилання нагадує пошту", await q.get_by_label("Пошта").input_value() == "olia@example.com")
        await q.get_by_label("Новий пароль").fill("olia-pass-2")
        await q.get_by_role("button", name="Зберегти й увійти").click()
        await q.wait_for_url("**/finance/plan")
        # Лист
        await r3.clear_cookies(); await q.goto(BASE + "/login")
        await q.get_by_role("link", name="Забули пароль чи пошту?").click()
        await q.wait_for_url("**/forgot")
        await q.get_by_label("Пошта").fill("olia@example.com")
        await q.get_by_role("button", name="Надіслати посилання").click()
        await q.get_by_role("heading", name="Перевірте пошту").wait_for()
        await q.goto(BASE + "/reset?code=" + fake("/_code")["code"])
        await q.get_by_label("Новий пароль").fill("olia-pass-3")
        await q.get_by_role("button", name="Зберегти").click()
        await q.wait_for_url("**/finance/plan")
        ok("пароль змінено листом", next(u for u in fake("/_state")["users"] if u["id"] == olia["id"])["password"] == "olia-pass-3")
        await o.goto(BASE + "/reset?code=bad"); await o.get_by_role("heading", name="Посилання не діє").wait_for()
        ok("застарілий лист не відкриває зміну пароля іншого входу", True)

        # Прострочене й скасоване
        await o.goto(BASE + "/access")
        await o.get_by_role("button", name="Створити посилання").click()
        link = await o.get_by_label("Посилання", exact=True).input_value()
        await o.get_by_role("button", name="Скасувати запрошення").click()
        await o.get_by_text("Ще не використані").wait_for(state="detached")
        await q.goto(link); await q.get_by_role("heading", name="Посилання не діє").wait_for()
        await o.get_by_role("button", name="Створити посилання").click()
        link = await o.get_by_label("Посилання", exact=True).input_value()
        fake("/_expire", {})
        await q.goto(link); await q.get_by_role("heading", name="Посилання не діє").wait_for()
        ok("скасоване й прострочене посилання не діють", True)

        # Видалення
        r = await octx.request.delete(BASE + "/api/account", data={"password": "owner-pass-1"})
        ok("акаунт власниці захищено", r.status == 403, str(r.status))
        await g.goto(BASE + "/account")
        await g.get_by_role("button", name="Видалити акаунт").click()
        await g.get_by_label("Ваш пароль").fill("не той")
        await g.get_by_role("button", name="Видалити назавжди").click()
        await g.get_by_text("Неправильний пароль").wait_for()
        await g.get_by_label("Ваш пароль").fill("olia-pass-3")
        await g.get_by_role("button", name="Видалити назавжди").click()
        await g.wait_for_url("**/login")
        st = fake("/_state")
        ok("видалено акаунт, рядки й фото; дані власниці цілі", len(st["users"]) == 1 and not st["files"] and all(r.get("user_id") != olia["id"] for t in st["db"].values() for r in t) and st["db"]["categories"][0]["name"] == "Таємна витрата")

        # «Знахідки»: «Поділитися» без входу не губить адресу сайту
        n = await new(); s = await n.new_page()
        async def enter(path):
            await n.clear_cookies(); await s.goto("about:blank"); await s.goto(BASE + path); await s.wait_for_url(re.compile("/login"))
            await s.get_by_label("Пошта").fill("owner@example.com"); await s.get_by_label("Пароль").fill("owner-pass-1")
            await s.get_by_role("button", name="Увійти").click()
        await enter("/finds?title=S&text=https%3A%2F%2Fshop.example%2Fa%3Fx%3D1%26y%3D2")
        await s.get_by_role("button", name="Зберегти").click(); await s.locator(".fn-list li").wait_for()
        rows = fake("/_state")["db"]["saved_sites"]
        ok("Android: після входу сайт збережено в базі", [r["url"] for r in rows] == ["https://shop.example/a?x=1&y=2"], str(rows))
        await enter("/finds#https://shop.example/b?q=1&w=2")
        await s.get_by_label("Назва сайту").wait_for(); await s.get_by_role("button", name="Одяг", exact=True).click()
        await s.get_by_role("button", name="Зберегти").click(); await s.locator(".fn-list li").nth(1).wait_for()
        rows = fake("/_state")["db"]["saved_sites"]
        ok("iPhone: після входу сайт з тегом у базі", len(rows) == 2 and rows[-1]["url"] == "https://shop.example/b?q=1&w=2" and rows[-1]["tags"] == ["Одяг"], str(rows))
        await s.reload(); await s.locator(".fn-list li").nth(1).wait_for(); ok("список читається з бази", True)
        for bad in ("//evil.example", "/account", "https://evil.example"):
            await n.clear_cookies(); await s.goto(BASE + "/login?next=" + bad)
            await s.get_by_label("Пошта").fill("owner@example.com"); await s.get_by_label("Пароль").fill("owner-pass-1")
            await s.get_by_role("button", name="Увійти").click(); await s.wait_for_url("**/finance/plan")
        ok("після входу чужа адреса не відкривається", True)

        await g.goto(BASE + "/privacy"); await shot(g, "privacy")
        for w in (320, 390):
            for pg, path in ((o, "/account"), (o, "/access"), (g, "/privacy"), (g, "/login"), (g, "/forgot")):
                await pg.set_viewport_size({"width": w, "height": 800}); await pg.goto(BASE + path); await pg.wait_for_timeout(700)
                over = await pg.evaluate("document.documentElement.scrollWidth - innerWidth")
                ok(f"{path} вміщається на {w}px", over <= 0, str(over))
                if w == 390: await shot(pg, "phone" + path.replace("/", "-"))
        await b.close()
    sys.exit(f"НЕ ПРОЙШЛО: {fails}" if fails else 0)

asyncio.run(main())
