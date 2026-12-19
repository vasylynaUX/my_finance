# Налаштування періодів у демо-режимі: NEXT_PUBLIC_DEMO=1 npx next dev -p 3123, потім python3 tests/period_e2e.py
# Дата в браузері фіксована: 19 грудня 2026. Потрібен Python-пакет playwright і Chrome.
import asyncio, json, re, sys
from playwright.async_api import async_playwright

BASE = "http://localhost:3123"
results = []

def ok(name, cond, extra=""):
    results.append(bool(cond))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{extra}]" if extra and not cond else ""))

G, C = "g-1", "c-1"
SEED = {
    "groups": [{"id": G, "name": "Обов'язкове", "color": "#5B8DEF", "tag": "required", "sort": 10}],
    "categories": [{"id": C, "name": "Оренда", "group_id": G, "sort": 10, "archived": False, "icon": "home", "auto": True}],
    # Старі ключі A/B: мають прочитатися як дати початку.
    "plans": [
        {"id": "p1", "period": "2026-12-B", "category_id": C, "amount": 100, "fact": None, "paid": False},
        {"id": "p2", "period": "2027-01-A", "category_id": C, "amount": 50, "fact": None, "paid": False},
        {"id": "p3", "period": "2027-01-B", "category_id": C, "amount": 70, "fact": 10, "paid": False},
    ],
    "incomes": [{"id": "i1", "period": "2026-12-B", "name": "Аванс", "date": "2026-12-18", "expected": 1000, "received": None, "kind": "period", "sort": 10}],
    "debts": [],
    "periods": [
        {"key": "2026-12-B", "hidden_categories": [], "income_carried": True, "started": True},
        {"key": "2027-01-A", "hidden_categories": [], "income_carried": False, "started": True},
    ],
    "subscriptions": [],
}

async def h1(pg):
    return (await pg.locator(".pbar h1").inner_text()).strip()

async def store(pg):
    return json.loads(await pg.evaluate("localStorage.getItem('budget-demo-v2')"))

async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        for width, name in [(1440, "desktop"), (390, "phone")]:
            ctx = await br.new_context(viewport={"width": width, "height": 1000}, color_scheme="dark", locale="uk-UA", timezone_id="Europe/Kyiv", device_scale_factor=2 if width < 500 else 1)
            await ctx.add_init_script("""{
              const T = new Date('2026-12-19T12:00:00+02:00').getTime(); const D = Date;
              globalThis.Date = class extends D { constructor(...a) { super(...(a.length ? a : [T])); } static now() { return T; } };
            }""")
            pg = await ctx.new_page()
            errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            await pg.goto(BASE + "/finance/plan")
            await pg.evaluate("s => localStorage.setItem('budget-demo-v2', s)", json.dumps(SEED))
            await pg.reload()
            await pg.wait_for_selector(".pbar h1")
            ok(f"{name}: поточний період зі старого ключа", await h1(pg) == "18 грудня – 3 січня", await h1(pg))
            sub = await pg.locator(".pbar p").inner_text()
            ok(f"{name}: під назвою — дохід періоду", sub.startswith("Аванс"), sub)

            await pg.get_by_role("button", name="Налаштувати періоди").click()
            dlg = pg.locator("dialog[open]")
            await dlg.wait_for()
            ok(f"{name}: зараз двічі на місяць", "двічі на місяць: від 4 і від 18" in await dlg.inner_text())
            await dlg.get_by_role("radio", name=re.compile("^Місяць")).check()
            await dlg.get_by_label("Місяць починається з числа").select_option("4")
            prev = await dlg.locator(".field", has_text="Найближчі періоди").inner_text()
            ok(f"{name}: прев'ю місяця", "4 січня – 3 лютого" in prev and "4 лютого – 3 березня" in prev, prev)
            await pg.screenshot(path=f"/tmp/period-settings-{name}.png")
            await dlg.get_by_role("button", name="Зберегти").click()
            await dlg.wait_for(state="detached")
            ok(f"{name}: поточний період не змінився", await h1(pg) == "18 грудня – 3 січня", await h1(pg))
            await pg.get_by_role("button", name="Наступний період").click()
            ok(f"{name}: наступний — місяць", await h1(pg) == "4 січня – 3 лютого", await h1(pg))
            s = await store(pg)
            jan = [x for x in s["plans"] if x["period"] == "2027-01-04"]
            ok(f"{name}: плани 4 і 18 січня об'єднані", len(jan) == 1 and jan[0]["amount"] == 120 and jan[0]["fact"] == 10, str(s["plans"]))
            ok(f"{name}: старих ключів не лишилось", not any(x["period"].endswith(("A", "B", "-18")) and x["period"] > "2027" for x in s["plans"]), str(s["plans"]))
            ok(f"{name}: правило збережено", s["rules"][-1] == {"kind": "month", "day": 4, "from": "2027-01-04"}, str(s["rules"]))
            await pg.reload()
            await pg.wait_for_selector(".pbar h1")
            await pg.get_by_role("button", name="Наступний період").click()
            ok(f"{name}: після перезавантаження теж місяць", await h1(pg) == "4 січня – 3 лютого", await h1(pg))
            await pg.get_by_role("button", name="Попередній період").click()

            # Тиждень з поточного періоду: поточний скорочується до неділі.
            await pg.get_by_role("button", name="Налаштувати періоди").click()
            dlg = pg.locator("dialog[open]")
            await dlg.get_by_role("radio", name=re.compile("^Тиждень")).check()
            await dlg.get_by_role("radio", name=re.compile("^З поточного періоду")).check()
            await dlg.get_by_role("button", name="Зберегти").click()
            await dlg.wait_for(state="detached")
            ok(f"{name}: тиждень, поточний 18–20 грудня", await h1(pg) == "18–20 грудня", await h1(pg))
            await pg.get_by_role("button", name="Наступний період").click()
            ok(f"{name}: далі 21–27 грудня", await h1(pg) == "21–27 грудня", await h1(pg))
            s = await store(pg)
            ok(f"{name}: правило місяця замінене тижнем", [r["kind"] for r in s["rules"]] == ["half", "week"], str(s["rules"]))
            await pg.goto(BASE + "/finance/overview")
            await pg.wait_for_selector(".pbar h1")
            await pg.goto(BASE + "/finance/operations")
            await pg.wait_for_timeout(500)
            ok(f"{name}: без помилок", not errs, str(errs))
            await ctx.close()
        await br.close()
    print(f"\n{sum(results)}/{len(results)} passed")
    sys.exit(0 if all(results) else 1)

asyncio.run(main())
