# Наскрізна перевірка «Вішліста» в демо-режимі: власниця й гості за посиланням.
# NEXT_PUBLIC_DEMO=1 npx next dev -p 3123, потім python3 tests/wishlist_e2e.py
# Потрібен Python-пакет playwright і Chrome. У демо-режимі все в localStorage, тож «гість» — це інша вкладка того ж браузера,
# а «інший гість» — інший ключ гостя в localStorage.
import asyncio, os, re, sys
from playwright.async_api import async_playwright

BASE = "http://localhost:3123"
SHOTS = os.environ.get("SHOTS", "/tmp/")
results = []

def ok(name, cond, extra=""):
    results.append((name, bool(cond), extra))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{extra}]" if extra else ""))

def col(pg, name):
    return pg.locator(f'section[aria-label="Група {name}"]')

def sp(t):
    # Числа на сторінці розділені нерозривним пробілом — порівнюємо зі звичайним.
    return re.sub(r"[\u00a0\u202f]", " ", t).strip()

async def tile(pg, label):
    t = await pg.locator(".tile", has=pg.locator(".k", has_text=label)).first.locator(".v").inner_text()
    return sp(t)

async def new_group(pg, name):
    if await pg.locator(".wl-start").count():  # перша група: форма просто на сторінці
        await pg.get_by_label("Назва групи").fill(name)
        await pg.locator(".wl-start").get_by_role("button", name="Створити групу").click()
        await pg.wait_for_timeout(250)
        return
    await pg.get_by_role("button", name="Створити групу").first.click()
    await pg.get_by_label("Назва групи").fill(name)
    await pg.locator(".modal").get_by_role("button", name="Створити").click()
    await pg.wait_for_timeout(250)

async def add_wish(pg, group, title, price=None, prio=None, notes="", groups=()):
    await col(pg, group).get_by_role("button", name="Додати бажання").click()
    m = pg.locator(".modal")
    await m.get_by_label("Назва").fill(title)
    if price is not None: await m.get_by_label("Ціна").fill(str(price))
    if notes: await m.get_by_label("Мої побажання").fill(notes)
    if prio: await m.get_by_role("radio", name=prio).click()
    for g in groups: await m.get_by_role("button", name=g, exact=True).click()
    await m.get_by_role("button", name="Зберегти").click()
    await pg.wait_for_timeout(250)

async def share_link(pg, group):
    await col(pg, group).get_by_role("button", name="Посилання").click()
    url = await pg.locator("#wl-share-url").input_value()
    await pg.locator(".modal").get_by_role("button", name="Готово").click()
    return url

async def guest_state(gp, title):
    card = gp.locator(".wl-gcard", has=gp.locator(".wl-card-title", has_text=title))
    if await card.count() == 0: return "absent"
    if await card.get_by_role("button", name=re.compile("^Беру")).count(): return "free"
    if await card.get_by_text("Ти береш це").count(): return "mine"
    if await card.get_by_text("Зайнято").count(): return "taken"
    return "?"

async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await br.new_context(viewport={"width": 1440, "height": 1000}, color_scheme="dark", locale="uk-UA", timezone_id="Europe/Kyiv")
        await ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin=BASE)
        pg = await ctx.new_page()
        errs = []
        def watch(page):
            page.on("pageerror", lambda e: errs.append(str(e)))
            page.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" and "favicon" not in m.text and "fonts" not in m.text and "ERR_TUNNEL" not in m.text else None)
        watch(pg)

        await pg.goto(BASE + "/finance/plan")
        await pg.evaluate("localStorage.clear(); sessionStorage.clear()")
        await pg.goto(BASE + "/finance/plan")
        await pg.get_by_role("link", name="Вішліст").click()
        await pg.wait_for_url("**/wishlist")
        await pg.wait_for_selector("h1:has-text('Вішліст')")
        ok("вкладка «Вішліст» у меню й активна", await pg.locator('.nav a[aria-current="page"]').inner_text() == "Вішліст")
        ok("порожній стан пропонує створити групу", await pg.get_by_text("Для якої нагоди збираєш бажання?").count() == 1)

        # ——— Групи ———
        await new_group(pg, "Друзі")
        await new_group(pg, "Родина")
        await new_group(pg, "Колеги")
        names = await pg.locator(".wl-col-name").all_inner_texts()
        ok("три групи колонками", names == ["Друзі", "Родина", "Колеги"], str(names))
        await col(pg, "Колеги").get_by_role("button", name="Дії з групою Колеги").click()
        await pg.get_by_role("menuitem", name="Перейменувати").click()
        await pg.get_by_label("Назва групи").fill("Робота")
        await pg.locator(".modal").get_by_role("button", name="Зберегти").click()
        await pg.wait_for_timeout(200)
        ok("групу перейменовано", await col(pg, "Робота").count() == 1 and await col(pg, "Колеги").count() == 0)

        # ——— Бажання ———
        await add_wish(pg, "Друзі", "Навушники Sony", 13999, "Дуже хочу", "Чорні", groups=["Родина"])
        await add_wish(pg, "Родина", "Гейзерна кавоварка", 1850, "Дуже хочу")
        await add_wish(pg, "Родина", "Сукня", "3 200", "Було б добре", "Розмір S")
        await add_wish(pg, "Робота", "Кружка-термос", None, "Так, ідея")
        ok("бажання в двох групах показано в обох", await col(pg, "Друзі").get_by_text("Навушники Sony").count() == 1 and await col(pg, "Родина").get_by_text("Навушники Sony").count() == 1)
        ok("підказка «також у групі»", await col(pg, "Друзі").get_by_text("також у групі «Родина»").count() == 1)
        ok("сума бажань по валюті", await tile(pg, "Сума бажань") == "19 049 ₴", await tile(pg, "Сума бажань"))
        ok("лічильник бажань", await tile(pg, "Бажань") == "4")
        meta = sp(await col(pg, "Родина").locator(".wl-col-head .lb").inner_text())
        ok("шапка колонки: кількість і сума", meta.startswith("3 бажання · 19 049 ₴"), meta)
        order = await col(pg, "Родина").locator(".wl-card-title").all_inner_texts()
        ok("сортування за пріоритетом", order[-1] == "Сукня", str(order))
        chips = await col(pg, "Робота").locator(".chip").all_inner_texts()
        ok("бажання без ціни зберігається, пріоритет видно", chips == ["Так, ідея"], str(chips))

        # Перевірка форми: без групи і з поганою ціною зберегти не можна.
        await col(pg, "Робота").get_by_role("button", name="Додати бажання").click()
        m = pg.locator(".modal")
        await m.get_by_label("Назва").fill("Тест")
        await m.get_by_role("button", name="Робота", exact=True).click()
        ok("без групи зберегти не можна", await m.get_by_role("button", name="Зберегти").is_disabled())
        await m.get_by_role("button", name="Робота", exact=True).click()
        await m.get_by_label("Ціна").fill("abc")
        ok("неправильна ціна блокує збереження", await m.get_by_role("button", name="Зберегти").is_disabled())
        await m.get_by_role("button", name="Скасувати").click()

        # Редагування.
        await col(pg, "Родина").get_by_role("button", name="Сукня. Відкрити").click()
        await pg.locator(".modal").get_by_label("Назва").fill("Сукня вечірня")
        await pg.locator(".modal").get_by_role("button", name="Зберегти").click()
        await pg.wait_for_timeout(200)
        ok("бажання відредаговано", await col(pg, "Родина").get_by_text("Сукня вечірня").count() == 1)

        # ——— Сюрприз ———
        await col(pg, "Друзі").get_by_role("switch", name="Сюрприз").click()
        await pg.wait_for_timeout(250)
        ok("сюрприз увімкнено для «Друзі»", await col(pg, "Друзі").get_by_role("switch", name="Сюрприз").get_attribute("aria-checked") == "true")
        ok("плашка «Бронювання приховані»", await col(pg, "Друзі").get_by_text("Бронювання приховані від тебе").count() == 1)
        ok("у «Родини» сюрпризу немає", await col(pg, "Родина").get_by_text("Бронювання приховані від тебе").count() == 0)

        # ——— Гість ———
        link = await share_link(pg, "Родина")
        ok("посилання має вигляд /w/<ключ>", re.match(r"^http://localhost:3123/w/[A-Za-z0-9_-]{32,}$", link) is not None, link)
        await col(pg, "Родина").get_by_role("button", name="Посилання").click()
        await pg.locator(".modal").get_by_role("button", name="Копіювати").click()
        await pg.wait_for_timeout(150)
        clip = await pg.evaluate("navigator.clipboard.readText()")
        ok("посилання копіюється", clip == link)
        await pg.locator(".modal").get_by_role("button", name="Готово").click()

        gp = await ctx.new_page()
        watch(gp)
        await gp.goto(link)
        await gp.wait_for_selector(".wl-guest-h1")
        ok("гість бачить назву групи", await gp.locator(".wl-guest-h1").inner_text() == "Родина")
        ok("гість не бачить меню сайту", await gp.locator(".nav").count() == 0)
        titles = await gp.locator(".wl-card-title").all_inner_texts()
        ok("гість бачить лише бажання цієї групи", sorted(titles) == sorted(["Навушники Sony", "Гейзерна кавоварка", "Сукня вечірня"]), str(titles))
        ok("гість бачить побажання", await gp.get_by_text("Розмір S").count() == 1)
        await gp.get_by_role("button", name="Беру: Гейзерна кавоварка").click()
        await gp.wait_for_timeout(300)
        ok("гість забронював — «Ти береш це»", await guest_state(gp, "Гейзерна кавоварка") == "mine")
        await gp.get_by_role("button", name="Беру: Навушники Sony").click()
        await gp.wait_for_timeout(300)

        await pg.reload()
        await pg.wait_for_selector(".wl-col")
        ok("власниця бачить бронь без імені (без сюрпризу)", await col(pg, "Родина").locator(".wl-card", has_text="Гейзерна кавоварка").get_by_text("Заброньовано").count() == 1)
        ok("бронь бажання з групою-сюрпризом прихована всюди", await pg.locator(".wl-card", has_text="Навушники Sony").get_by_text("Заброньовано").count() == 0)
        # Вимкнула сюрприз — бронь з'являється.
        await col(pg, "Друзі").get_by_role("switch", name="Сюрприз").click()
        await pg.wait_for_timeout(400)
        ok("без сюрпризу бронь навушників видно", await col(pg, "Друзі").locator(".wl-card", has_text="Навушники Sony").get_by_text("Заброньовано").count() == 1)
        await col(pg, "Друзі").get_by_role("switch", name="Сюрприз").click()
        await pg.wait_for_timeout(400)

        # Бронь діє в усіх групах: через посилання «Друзі» навушники зайняті для іншого гостя.
        friends = await share_link(pg, "Друзі")
        mine = await gp.evaluate("localStorage.getItem('wishlist-guest-key')")
        await gp.evaluate("localStorage.setItem('wishlist-guest-key', 'another-guest-another-guest-1234')")
        await gp.goto(friends)
        await gp.wait_for_selector(".wl-guest-h1")
        ok("інший гість бачить «Зайнято» в іншій групі", await guest_state(gp, "Навушники Sony") == "taken")
        await gp.goto(link)
        await gp.wait_for_selector(".wl-guest-h1")
        ok("інший гість: кавоварка «Зайнято», без кнопок", await guest_state(gp, "Гейзерна кавоварка") == "taken")
        order = await gp.locator(".wl-card-title").all_inner_texts()
        ok("спершу вільні, потім зайняті", order[0] == "Сукня вечірня", str(order))
        await gp.evaluate(f"localStorage.setItem('wishlist-guest-key', {mine!r})")
        await gp.reload()
        await gp.wait_for_selector(".wl-guest-h1")
        await gp.get_by_role("button", name="Скасувати бронь: Гейзерна кавоварка").click()
        await gp.wait_for_timeout(300)
        ok("свою бронь можна скасувати", await guest_state(gp, "Гейзерна кавоварка") == "free")

        # Двоє одночасно: перший виграє, другий бачить повідомлення.
        await gp.evaluate("""async () => {
          const s = JSON.parse(localStorage.getItem('wishlist-demo-v1'));
          const w = s.wishes.find(x => x.title === 'Сукня вечірня');
          s.res.push({ wish_id: w.id, guest: 'someone-else-someone-else-1234' });
          localStorage.setItem('wishlist-demo-v1', JSON.stringify(s));
        }""")
        await gp.get_by_role("button", name="Беру: Сукня вечірня").click()
        await gp.wait_for_timeout(300)
        ok("хтось встиг раніше — повідомлення і «Зайнято»", await gp.get_by_text("хтось щойно забронював").count() == 1 and await guest_state(gp, "Сукня вечірня") == "taken")
        await gp.screenshot(path=SHOTS + "wl_guest.png", full_page=True)

        # ——— Отримано ———
        await pg.reload()
        await pg.wait_for_selector(".wl-col")
        await col(pg, "Родина").get_by_role("button", name="Гейзерна кавоварка. Відкрити").click()
        await pg.locator(".modal").get_by_label("Отримано").check()
        await pg.locator(".modal").get_by_role("button", name="Зберегти").click()
        await pg.wait_for_timeout(250)
        ok("власниця позначила «Отримано»", await col(pg, "Родина").locator(".wl-card.got", has_text="Гейзерна кавоварка").get_by_text("Отримано").count() == 1)
        ok("отримане не рахується в сумі", await tile(pg, "Сума бажань") == "17 199 ₴", await tile(pg, "Сума бажань"))
        await gp.reload()
        await gp.wait_for_selector(".wl-guest-h1")
        ok("гість отриманого вже не бачить", await guest_state(gp, "Гейзерна кавоварка") == "absent")

        # ——— Доступ і нове посилання ———
        await col(pg, "Родина").get_by_role("button", name="Посилання").click()
        await pg.locator(".modal").get_by_role("switch", name=re.compile("Доступ за посиланням")).click()
        await pg.wait_for_timeout(150)
        await gp.reload()
        await gp.wait_for_selector(".wl-guest-h1")
        ok("закритий доступ: «Список недоступний»", await gp.locator(".wl-guest-h1").inner_text() == "Список недоступний")
        await pg.locator(".modal").get_by_role("switch", name=re.compile("Доступ за посиланням")).click()
        await pg.locator(".modal").get_by_role("button", name="Згенерувати").click()
        await pg.locator(".modal").get_by_role("button", name="Так, замінити").click()
        await pg.wait_for_timeout(200)
        new_link = await pg.locator("#wl-share-url").input_value()
        await pg.locator(".modal").get_by_role("button", name="Готово").click()
        ok("нове посилання інше", new_link != link and "/w/" in new_link)
        await gp.goto(link)
        await gp.wait_for_selector(".wl-guest-h1")
        ok("старе посилання не працює", await gp.locator(".wl-guest-h1").inner_text() == "Список недоступний")
        await gp.goto(new_link)
        await gp.wait_for_selector(".wl-guest-h1")
        ok("нове посилання працює", await gp.locator(".wl-guest-h1").inner_text() == "Родина")

        # ——— Згортання колонки ———
        await col(pg, "Робота").get_by_role("button", name="Згорнути групу Робота").click()
        ok("колонку згорнуто", await col(pg, "Робота").locator(".wl-col-body").count() == 0)
        await pg.reload()
        await pg.wait_for_selector(".wl-col")
        ok("згорнута колонка лишається згорнутою", await col(pg, "Робота").locator(".wl-col-body").count() == 0 and await col(pg, "Робота").get_by_role("button", name="Розгорнути групу Робота").count() == 1)
        await col(pg, "Робота").get_by_role("button", name="Розгорнути групу Робота").click()

        # ——— Підтягування з сайту: внутрішні адреси заборонені ———
        r = await pg.evaluate("fetch('/api/link-preview?url=' + encodeURIComponent('http://127.0.0.1/plan')).then(async r => [r.status, (await r.json()).error])")
        ok("сервер не ходить на внутрішні адреси", "недоступна" in r[1], str(r))
        r = await pg.evaluate("fetch('/api/link-preview?url=' + encodeURIComponent('http://169.254.169.254/latest/meta-data')).then(async r => [r.status, (await r.json()).error])")
        ok("сервер не ходить на службові адреси хмари", "недоступна" in r[1], str(r))
        r = await pg.evaluate("fetch('/api/link-preview?url=' + encodeURIComponent('file:///etc/passwd')).then(async r => [r.status, (await r.json()).error])")
        ok("лише http(s)", "http" in r[1], str(r))
        await col(pg, "Робота").get_by_role("button", name="Додати бажання").click()
        await pg.locator(".modal").get_by_label("Посилання на товар").fill("http://192.168.0.1/item")
        await pg.locator(".modal").get_by_label("Назва").click()
        await pg.wait_for_timeout(800)
        st = await pg.locator(".modal [role=status]").inner_text()
        ok("форма каже, що підтягнути не вдалося, і пропонує вручну", "недоступна" in st, st)
        await pg.locator(".modal").get_by_role("button", name="Скасувати").click()

        await pg.screenshot(path=SHOTS + "wl_board.png", full_page=True)

        # ——— Видалення ———
        await col(pg, "Робота").get_by_role("button", name="Кружка-термос. Відкрити").click()
        await pg.locator(".modal").get_by_role("button", name="Видалити").click()
        await pg.locator(".modal").get_by_role("button", name="Так, видалити").click()
        await pg.wait_for_timeout(250)
        ok("бажання видалено", await pg.get_by_text("Кружка-термос").count() == 0)
        ok("сюрприз у «Друзі» досі ввімкнено", await col(pg, "Друзі").get_by_role("switch", name="Сюрприз").get_attribute("aria-checked") == "true")
        await col(pg, "Друзі").get_by_role("button", name="Навушники Sony. Відкрити").click()
        await pg.locator(".modal").get_by_role("button", name="Видалити").click()
        ok("у групі з сюрпризом — попередження про плани", await pg.locator(".modal").get_by_text("На це бажання можуть бути плани").count() == 1)
        await pg.locator(".modal").get_by_role("button", name="Ні").click()
        await pg.locator(".modal").get_by_role("button", name="Скасувати").click()
        await col(pg, "Друзі").get_by_role("button", name="Дії з групою Друзі").click()
        await pg.get_by_role("menuitem", name="Видалити групу").click()
        txt = await pg.locator(".modal").inner_text()
        ok("при видаленні групи сказано, що бажання з інших груп лишаться", "лишиться в інших групах" in txt, txt[:200])
        await pg.locator(".modal").get_by_role("button", name="Так, видалити").click()
        await pg.wait_for_timeout(250)
        ok("групу видалено, спільне бажання лишилось у «Родині»", await col(pg, "Друзі").count() == 0 and await col(pg, "Родина").get_by_text("Навушники Sony").count() == 1)
        await pg.reload()
        await pg.wait_for_selector(".wl-col")
        names = await pg.locator(".wl-col-name").all_inner_texts()
        ok("після перезавантаження все на місці", names == ["Родина", "Робота"] and await pg.get_by_text("Сукня вечірня").count() == 1, str(names))

        # ——— Телефон ———
        mob = await br.new_context(viewport={"width": 375, "height": 812}, color_scheme="dark", locale="uk-UA", is_mobile=True, has_touch=True)
        mp = await mob.new_page()
        watch(mp)
        await mp.goto(new_link)  # інший контекст — свій localStorage: посилання з демо тут не існує
        await mp.wait_for_selector(".wl-guest-h1")
        ok("на телефоні сторінка гостя без горизонтальної прокрутки", await mp.evaluate("document.documentElement.scrollWidth <= window.innerWidth"))
        await mp.goto(BASE + "/wishlist")
        await mp.wait_for_selector("h1:has-text('Вішліст')")
        ok("на телефоні меню вміщується", await mp.evaluate("(() => { const n = document.querySelector('.nav'); return n.scrollWidth <= n.clientWidth + 1; })()"))
        ok("на телефоні вкладка без горизонтальної прокрутки сторінки", await mp.evaluate("document.documentElement.scrollWidth <= window.innerWidth"))
        await mp.screenshot(path=SHOTS + "wl_mobile.png")
        await mob.close()

        ok("без помилок у консолі", not errs, "; ".join(errs[:5]))
        await br.close()

    passed = sum(1 for _, c, _ in results if c)
    print(f"\n{passed}/{len(results)} passed")
    sys.exit(0 if passed == len(results) else 1)

asyncio.run(main())
