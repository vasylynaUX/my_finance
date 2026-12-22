# Прибирання категорії з «Плану» в демо-режимі: NEXT_PUBLIC_DEMO=1 npx next dev -p 3123, потім python3 tests/hide_category_e2e.py
import asyncio, re, sys
from playwright.async_api import async_playwright

BASE = "http://localhost:3123"
SHOTS = "/tmp/"
results = []

def ok(name, cond, extra=""):
    results.append(bool(cond))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{extra}]" if extra and not cond else ""))

async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await br.new_context(viewport={"width": 1440, "height": 1000}, device_scale_factor=2, color_scheme="dark", locale="uk-UA", timezone_id="Europe/Kyiv")
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        w = lambda t=300: pg.wait_for_timeout(t)
        btn = lambda name, **k: pg.get_by_role("button", name=name, **k)
        dlg = pg.locator("dialog[open]")

        async def tile(label):
            t = await pg.locator(".tile:visible", has=pg.locator(".k", has_text=label)).first.locator(".v").inner_text()
            return int(re.sub(r"[^\d]", "", t) or 0)
        async def setcell(label, v):
            el = pg.get_by_label(label, exact=True)
            await el.click(); await el.fill(str(v)); await el.press("Enter"); await w(150)
        async def cards(): return await pg.locator(".grp:visible h3").all_inner_texts()
        async def plans(): return await pg.evaluate("JSON.parse(localStorage['budget-demo-v2']).plans.map(p => [p.period, p.category_id, p.amount, p.fact]).sort()")
        async def hide(name):
            await btn(f"Дії з категорією {name}").click()
            await pg.get_by_role("menuitem", name="Прибрати з плану").click()
            await dlg.get_by_role("button", name="Прибрати з плану").click(); await w()

        await pg.goto(BASE + "/finance/plan")
        await btn("Орендую житло").click()
        await btn(re.compile(r"^Додати \d+ витрат")).click(); await w(500)
        await btn("Додати дохід").click()
        await pg.fill("#if-name", "Аванс"); await pg.fill("#if-got", "20000")
        await dlg.get_by_role("button", name="Зберегти", exact=True).click(); await w()
        await setcell("План: Оренда", 5000)
        await setcell("План: Кафе й ресторани", 900); await setcell("Факт: Кафе й ресторани", 400)
        before = await plans()

        # Діалог і скасування
        await btn("Дії з категорією Хочу").click()
        await pg.get_by_role("menuitem", name="Прибрати з плану").click()
        t = await dlg.inner_text()
        ok("діалог пояснює, що витрати збережуться", "Прибрати «Хочу» з плану?" in t and "збережуться" in t and "«Категорії»" in t, t)
        await pg.screenshot(path=SHOTS + "hide-dialog.png")
        await dlg.get_by_role("button", name="Скасувати").click()
        ok("скасування нічого не змінює", "Хочу" in await cards())

        await hide("Хочу")
        ok("картка зникла", "Хочу" not in await cards())
        ok("план і факт збережені", await plans() == before)
        ok("заплановано без прибраної категорії", await tile("Заплановано") == 5000, await tile("Заплановано"))
        ok("витрачене лишається витраченим", await tile("Витрачено") == 400)
        ok("витрачене не вважається вільним", await tile("Ще не розподілено") == 20000 - 5000 - 400, await tile("Ще не розподілено"))
        await pg.screenshot(path=SHOTS + "hide-after.png", full_page=True)

        # Вибір витрат періоду не псує прибрану категорію
        await btn("Витрати періоду").click()
        await dlg.get_by_role("button", name="Застосувати").click(); await w()
        ok("«Витрати періоду» не чіпає прибрану категорію", await plans() == before and "Хочу" not in await cards())

        # Попередній період не змінився, наступний успадковує
        await btn("Попередній період").click(); await btn("Почати з нуля").click(); await w()
        ok("у попередньому періоді категорія лишилась", "Хочу" in await cards())
        await btn("До поточного").click()
        await btn("Наступний період").click(); await btn("Перенести план").first.click()
        await dlg.locator("input[type=radio]").nth(1).check()
        await dlg.get_by_role("button", name="Перенести план").click(); await w()
        ok("у наступному періоді її теж немає, навіть після перенесення плану", "Хочу" not in await cards(), await cards())
        await btn("До поточного").click()

        # Категорії: нічого не видалено
        await pg.goto(BASE + "/finance/categories"); await pg.wait_for_selector(".cblock")
        ok("на «Категоріях» усе на місці", await pg.locator(".clist li", has_text="Кафе й ресторани").count() == 1)
        await pg.goto(BASE + "/finance/overview"); await pg.wait_for_selector("#an-title")
        ok("«Огляд» показує витрачене", await tile("Витрачено") == 400 and await pg.locator(".bar-list li", has_text="Кафе й ресторани").count() == 1)

        # Повернення
        await pg.goto(BASE + "/finance/plan"); await pg.wait_for_selector(".grp")
        await btn("Повернути в план категорію Хочу").click(); await w()
        ok("категорія повернулась із сумами", await pg.get_by_label("План: Кафе й ресторани", exact=True).input_value() == "900"
           and await pg.get_by_label("Факт: Кафе й ресторани", exact=True).input_value() == "400")
        ok("заплановано знову 5 900", await tile("Заплановано") == 5900)
        await btn("Наступний період").click(); await w()
        ok("у наступному періоді теж повернулась, з перенесеною сумою", "Хочу" in await cards() and await pg.get_by_label("План: Кафе й ресторани", exact=True).input_value() == "900")
        await btn("До поточного").click()

        # Нова витрата в прибраній категорії повертає її
        await hide("Хочу")
        await btn("Створити витрату").click()
        await dlg.locator(".chips button", has_text="Хочу").click()
        await pg.fill("#ef-name", "Кіно"); await pg.fill("#ef-plan", "300")
        await dlg.get_by_role("button", name="Створити", exact=True).click(); await w()
        ok("нова витрата повертає категорію", "Хочу" in await cards() and await pg.get_by_label("План: Кіно", exact=True).count() == 1)
        await hide("Хочу")
        await pg.locator(".toast button").click(); await w()
        ok("«Повернути» у сповіщенні", "Хочу" in await cards())

        # Підказка про борг без графіка
        await btn("Оплата частинами").click()
        await pg.screenshot(path=SHOTS + "hide-debt.png")
        await btn("Додайте як звичайну витрату").click()
        ok("підказка відкриває звичайну витрату в «Боргах»", await dlg.locator('.chips button[aria-pressed="true"]').first.inner_text() == "Борги"
           and "Нова витрата" in await dlg.inner_text())
        await dlg.get_by_role("button", name="Скасувати").click()

        # Оплата частинами на «Огляді»: погашено ліворуч, лишилось праворуч під лінією
        await btn("Оплата частинами").click()
        await pg.fill("#df-name", "iPhone 18Pro"); await pg.fill("#df-total", "100000"); await pg.fill("#df-n", "10")
        await pg.fill("#df-day", "21"); await pg.fill("#df-pay", "10000")
        await dlg.get_by_role("button", name="Зберегти").click(); await w()
        for size in [(1440, 1000), (390, 844)]:
            await pg.set_viewport_size({"width": size[0], "height": size[1]})
            await pg.goto(BASE + "/finance/overview"); await pg.wait_for_selector("#debts-title")
            await pg.locator("summary", has_text="Детально по боргах").click()
            li = pg.locator(".sub-list li", has_text="iPhone")
            line = await li.locator(".track").bounding_box()
            a = await li.locator(".debt-sums > span").nth(0).bounding_box()
            z = await li.locator(".debt-sums > span").nth(1).bounding_box()
            ok(f"{size[0]}: суми під лінією по краях", a["y"] > line["y"] and abs(a["x"] - line["x"]) < 2 and abs(z["x"] + z["width"] - line["x"] - line["width"]) < 2 and abs(a["y"] - z["y"]) < 3, [line, a, z])
            await pg.locator("section", has=pg.locator("#debts-title")).screenshot(path=SHOTS + f"hide-debts-{size[0]}.png")
        await pg.goto(BASE + "/finance/plan"); await pg.wait_for_selector(".grp")
        ok("телефон: сторінка не ширша за екран", await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        await pg.locator(".grp", has=pg.locator("h3", has_text="Борги")).screenshot(path=SHOTS + "hide-phone-debts.png")
        ok("без помилок", not errs, errs[:3])
        await br.close()

asyncio.run(main())
print(f"\n{sum(results)}/{len(results)} passed")
sys.exit(0 if all(results) else 1)
