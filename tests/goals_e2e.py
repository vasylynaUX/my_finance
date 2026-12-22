# Наскрізна перевірка сторінки «Цілі» в демо-режимі.
# NEXT_PUBLIC_DEMO=1 npx next dev -p 3123, потім python3 tests/goals_e2e.py
# Потрібен Python-пакет playwright і Chrome. Скріншоти зберігаються в SHOTS.
import asyncio, os, re, sys, tempfile
from playwright.async_api import async_playwright

BASE = "http://localhost:3123"
SHOTS = os.environ.get("SHOTS", "/tmp/")
results = []

# Маленьке PNG 40×30 для перевірки завантаження фото.
def make_png(w=40, h=30):
    import struct, zlib
    raw = b"".join(b"\x00" + bytes([124, 92, 250]) * w for _ in range(h))
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")

PNG = make_png()

def ok(name, cond, extra=""):
    results.append((name, bool(cond), extra))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{extra}]" if extra else ""))

async def tab(pg, name):
    await pg.get_by_role("tab", name=name).click()
    await pg.wait_for_timeout(300)

async def main():
    img = os.path.join(tempfile.mkdtemp(), "photo.png")
    open(img, "wb").write(PNG)
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await br.new_context(viewport={"width": 1440, "height": 1000}, color_scheme="dark", locale="uk-UA", timezone_id="Europe/Kyiv")
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" and "favicon" not in m.text and "fonts" not in m.text and "ERR_TUNNEL" not in m.text else None)

        # Чистий старт + стартовий набір бюджету (потрібна група «Накопичення»).
        await pg.goto(BASE + "/finance/plan")
        await pg.evaluate("localStorage.clear(); sessionStorage.clear()")
        await pg.goto(BASE + "/finance/plan")
        await pg.get_by_role("button", name="Додати 12 витрат").click()
        await pg.wait_for_timeout(500)

        await pg.get_by_role("link", name="Цілі").click()
        await pg.wait_for_url("**/goals")
        await pg.wait_for_selector("text=Цілі на")
        title = await pg.locator("h1:visible").inner_text()
        ok("заголовок року", title.startswith("Цілі на 20"), title)
        year = int(title.split()[-1])
        tabs = await pg.get_by_role("tab").all_inner_texts()
        ok("4 вкладки", tabs == ["Мудборд", "Список цілей", "Мандала", "Трекер звичок"], str(tabs))

        # ——— Слово року ———
        await pg.get_by_role("button", name="Додати слово року").click()
        await pg.get_by_label("Слово року", exact=True).fill("Сміливість")
        await pg.get_by_label("Слово року", exact=True).press("Enter")
        ok("слово року збережено", await pg.get_by_role("button", name="Слово року: Сміливість. Змінити").count() == 1)

        # ——— Мудборд ———
        await tab(pg, "Мудборд")
        await pg.get_by_role("button", name="Додати напис").click()
        await pg.locator(".modal textarea").fill("Маленькі кроки щодня")
        await pg.locator(".modal input.input").fill("афірмація")
        await pg.locator(".modal .chips button", has_text="Фіолетова").first.click() if await pg.locator(".modal .chips button", has_text="Фіолетова").count() else None
        await pg.locator(".modal").get_by_role("button", name="Зберегти").click()
        await pg.wait_for_timeout(300)
        ok("напис з'явився", await pg.locator(".mood-card.text", has_text="Маленькі кроки щодня").count() == 1)

        await pg.get_by_label("Вибрати фото").set_input_files(img)
        await pg.wait_for_selector(".mood-card.photo img", timeout=8000)
        cards = pg.locator(".mood-card")
        ok("фото завантажено", await pg.locator(".mood-card.photo img").count() == 1)
        first_is_text = "text" in (await cards.nth(0).get_attribute("class"))
        await cards.nth(1).hover()
        await cards.nth(1).get_by_role("button", name="Пересунути раніше").click()
        await pg.wait_for_timeout(200)
        now_first_text = "text" in (await cards.nth(0).get_attribute("class"))
        ok("порядок карток змінюється", first_is_text != now_first_text)
        photo = pg.locator(".mood-card.photo")
        await photo.hover()
        before = await photo.get_attribute("style")
        await photo.get_by_role("button", name=re.compile("^Розмір: ")).click()
        await pg.wait_for_timeout(150)
        style = await photo.get_attribute("style")
        ok("розмір фото змінюється", style != before, f"{before} → {style}")
        await photo.hover()
        await photo.get_by_role("button", name="Змінити підпис фото").click()
        await pg.locator(".modal textarea").fill("Японія восени")
        await pg.locator(".modal").get_by_role("button", name="Зберегти").click()
        await pg.wait_for_timeout(300)
        ok("підпис фото", "Японія восени" in await photo.inner_text())
        await pg.screenshot(path=SHOTS + "goals-mood.png")
        txt = pg.locator(".mood-card.text")
        await txt.hover()
        await txt.get_by_role("button", name="Видалити напис").click()
        await pg.wait_for_timeout(300)
        ok("напис видалено", await pg.locator(".mood-card.text").count() == 0)
        await pg.locator(".toast button:visible").click()
        await pg.wait_for_timeout(400)
        ok("видалення напису можна скасувати", await pg.locator(".mood-card.text").count() == 1)

        # ——— Списки цілей ———
        await tab(pg, "Список цілей")
        await pg.get_by_role("button", name="Створити порожній список").click()
        await pg.wait_for_timeout(300)
        ok("список створено", await pg.locator(".toolbar h2", has_text=f"Головне у {year}").count() == 1)
        for t, pr in [("Пробігти півмарафон", "high"), ("Прочитати 24 книжки", "medium"), ("Навчитися серфінгу", "low")]:
            await pg.get_by_label("Нова ціль", exact=True).fill(t)
            await pg.get_by_label("Пріоритет нової цілі").select_option(pr)
            await pg.get_by_role("button", name="Додати", exact=True).click()
            await pg.wait_for_timeout(200)
        high = await pg.locator("section.goal-grp").nth(0).inner_text()
        ok("ціль у групі «високий»", "Пробігти півмарафон" in high, high[:60])
        n = await pg.locator("li.goal-li").count()
        ok("3 цілі в списку", n == 3, str(n))
        await pg.get_by_label("Виконано: Прочитати 24 книжки").check()
        await pg.wait_for_timeout(200)
        ok("ціль виконана", await pg.locator(".goal-title.done", has_text="Прочитати 24 книжки").count() == 1)
        ok("лічильник виконаних", "1 з 3" in await pg.locator(".goal-main").inner_text())

        # Ціль з ціною → витрата в «Накопиченні»
        await pg.get_by_role("button", name="Змінити ціль «Навчитися серфінгу»").click()
        await pg.locator(".modal").get_by_role("radio", name="Високий").click()
        await pg.locator(".modal input[inputmode=decimal]").fill("30 000")
        await pg.wait_for_timeout(150)
        sel = pg.locator(".modal select")
        val = await sel.input_value()
        ok("пропонує створити витрату в «Накопиченні»", val == "new", val)
        await pg.locator(".modal").get_by_role("button", name="Зберегти").click()
        await pg.wait_for_timeout(500)
        high = await pg.locator("section.goal-grp").nth(0).inner_text()
        ok("пріоритет змінено на високий", "Навчитися серфінгу" in high)
        ok("ціль прив'язана до накопичення", "накопичення: Навчитися серфінгу" in high, high[:200])

        # Новий список, перейменування, видалення
        await pg.get_by_role("button", name="Новий список").click()
        await pg.locator(".modal input").fill("Подорожі")
        await pg.locator(".modal").get_by_role("button", name="Зберегти").click()
        await pg.wait_for_timeout(300)
        ok("другий список", await pg.locator(".list-btn").count() == 2)
        await pg.get_by_role("button", name="Змінити список «Подорожі»").click()
        await pg.locator(".modal input").fill("Мандри")
        await pg.locator(".modal").get_by_role("button", name="Зберегти").click()
        await pg.wait_for_timeout(300)
        ok("список перейменовано", await pg.locator(".toolbar h2", has_text="Мандри").count() == 1)
        await pg.get_by_role("button", name="Змінити список «Мандри»").click()
        await pg.locator(".modal").get_by_role("button", name="Видалити").click()
        await pg.locator(".modal").get_by_role("button", name="Так, видалити").click()
        await pg.wait_for_timeout(300)
        ok("список видалено", await pg.locator(".list-btn").count() == 1)
        await pg.get_by_role("button", name="Видалити ціль «Пробігти півмарафон»").click()
        await pg.wait_for_timeout(200)
        ok("ціль видалено", await pg.locator("li.goal-li").count() == 2)
        await pg.locator(".toast button:visible").click()
        await pg.wait_for_timeout(400)
        ok("видалення цілі можна скасувати", await pg.locator("li.goal-li").count() == 3)
        await pg.screenshot(path=SHOTS + "goals-list.png", full_page=True)

        # ——— Мандала ———
        await tab(pg, "Мандала")
        main_goal = pg.get_by_label("Головна ціль року", exact=True)
        await main_goal.fill("Спокійний і щасливий рік")
        await main_goal.press("Enter")
        a1 = pg.get_by_label("Напрям 1", exact=True)
        await a1.fill("Здоров'я")
        await a1.press("Enter")
        await pg.wait_for_timeout(200)
        mtext = await pg.locator(".mandala").inner_text()
        ok("напрям з'явився і у своєму блоці", mtext.count("Здоров'я") == 2, mtext[:80])
        await pg.get_by_role("button", name="Відкрити напрям Здоров'я").first.click()
        await pg.wait_for_timeout(200)
        s1 = pg.get_by_label("Крок 1", exact=True)
        await s1.fill("Біг 3 рази на тиждень")
        await s1.press("Enter")
        await pg.wait_for_timeout(200)
        await pg.get_by_role("button", name="Виконано: Біг 3 рази на тиждень").click()
        await pg.wait_for_timeout(200)
        prog = await pg.locator(".area-list li").first.inner_text()
        ok("прогрес напряму 1/8", "1/8" in prog, prog)
        await pg.screenshot(path=SHOTS + "goals-mandala.png", full_page=True)

        # ——— Трекер звичок ———
        await tab(pg, "Трекер звичок")
        await pg.locator(".habits-side .chips button", has_text="2 л води").click()
        await pg.wait_for_timeout(150)
        form = pg.locator("form[aria-labelledby=new-habit]")
        ok("ідея підставилась у форму", await form.locator("input").first.input_value() == "2 л води")
        start = await pg.evaluate("(() => { const d = new Date(); d.setDate(d.getDate() - 3); return d.toISOString().slice(0, 10); })()")
        await form.locator("input[type=date]").fill(start)
        await form.get_by_role("button", name="Почати звичку").click()
        await pg.wait_for_timeout(300)
        card = pg.locator("article.habit", has_text="2 л води")
        n = await card.locator("button.hd").count()
        ok("звичка на 30 днів: 30 кружечків", n == 30, str(n))
        await card.locator("button.hd").nth(0).click()
        await card.locator("button.hd").nth(1).click()
        await card.locator("button.hd.today").click()
        await pg.wait_for_timeout(200)
        ok("відмічено 3 дні", await card.locator("button.hd.on").count() == 3)
        ok("майбутні дні недоступні", await card.locator("button.hd:disabled").count() == 26)

        for name, days in [("Без солодкого", "21"), ("10 хв медитації", "45")]:
            await form.locator("input").first.fill(name)
            if days == "21":
                await form.get_by_role("button", name="21 день").click()
            else:
                await form.get_by_role("button", name="Своя").click()
                await pg.get_by_label("Своя кількість днів").fill(days)
            await form.locator("input[type=date]").fill(start)
            await form.get_by_role("button", name="Почати звичку").click()
            await pg.wait_for_timeout(300)
        n45 = await pg.locator("article.habit", has_text="10 хв медитації").locator("button.hd").count()
        ok("своя кількість днів (45)", n45 == 45, str(n45))
        await form.locator("input").first.fill("Читати 20 сторінок")
        await form.get_by_role("button", name="365 днів").click()
        await form.locator("input[type=date]").fill(start)
        await form.get_by_role("button", name="Почати звичку").click()
        await pg.wait_for_timeout(300)
        ok("річна звичка розбита по місяцях", await pg.locator("article.habit.long .hd-month").count() >= 12)

        # Картки «приклеюються»: між сусідніми картками в колонці лише відступ 16px.
        gaps = await pg.evaluate("""(() => {
          const cards = [...document.querySelectorAll('.habit-cols > .habit')].map(e => e.getBoundingClientRect());
          const out = [];
          for (const a of cards) for (const b of cards) if (Math.abs(a.left - b.left) < 2 && b.top > a.bottom - 1) out.push(b.top - a.bottom);
          return out;
        })()""")
        tight = [g for g in gaps if g < 40]
        ok("картки звичок без порожніх проміжків", tight and min(tight) <= 17, str(gaps))
        await pg.get_by_role("button", name="Змінити звичку «Без солодкого»").click()
        await pg.locator(".modal").get_by_role("button", name="Видалити").click()
        await pg.locator(".modal").get_by_role("button", name="Так, видалити").click()
        await pg.wait_for_timeout(300)
        ok("звичку видалено", await pg.locator("article.habit", has_text="Без солодкого").count() == 0)
        await pg.screenshot(path=SHOTS + "goals-habits.png", full_page=True)

        # ——— Після перезавантаження все на місці ———
        await pg.reload()
        await pg.wait_for_selector("text=Цілі на")
        ok("вкладка запам'ятовується", await pg.get_by_role("tab", name="Трекер звичок").get_attribute("aria-selected") == "true")
        ok("звички збережені", await pg.locator("article.habit").count() == 3 and await pg.locator("article.habit", has_text="2 л води").locator("button.hd.on").count() == 3)
        await tab(pg, "Список цілей")
        ok("цілі збережені", await pg.locator("li.goal-li").count() == 3)
        await tab(pg, "Мандала")
        ok("мандала збережена", "Біг 3 рази на тиждень" in await pg.locator(".mandala").inner_text())
        await tab(pg, "Мудборд")
        ok("мудборд збережений", await pg.locator(".mood-card.photo img").count() == 1 and await pg.locator(".mood-card.text").count() == 1)
        ok("слово року збережене", await pg.get_by_role("button", name="Слово року: Сміливість. Змінити").count() == 1)

        # Інший рік порожній
        await pg.get_by_role("button", name="Наступний рік").click()
        await pg.wait_for_timeout(300)
        ok("наступний рік — чиста дошка", await pg.locator(".mood-card").count() == 0 and f"{year + 1}" in await pg.locator("h1:visible").inner_text())
        await pg.get_by_role("button", name="Попередній рік").click()

        # Витрата для цілі з'явилась на «Категоріях»
        await pg.get_by_role("link", name="Мої фінанси").click(); await pg.wait_for_timeout(400)
        await pg.get_by_role("link", name="Категорії").click()
        await pg.wait_for_timeout(600)
        ok("витрата цілі є на «Категоріях»", await pg.get_by_text("Навчитися серфінгу").count() >= 1)

        # Телефон
        await pg.set_viewport_size({"width": 390, "height": 844})
        await pg.get_by_role("link", name="Цілі").click()
        await pg.wait_for_timeout(600)
        await tab(pg, "Мандала")
        over = await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
        ok("на телефоні без горизонтальної прокрутки", not over)
        await pg.screenshot(path=SHOTS + "goals-phone.png", full_page=True)

        ok("без помилок у консолі", not errs, "; ".join(errs[:5]))
        await br.close()

asyncio.run(main())
fails = [r for r in results if not r[1]]
print(f"\n{len(results) - len(fails)}/{len(results)} passed")
sys.exit(1 if fails else 0)
