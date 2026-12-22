# Стартовий набір нового акаунта: NEXT_PUBLIC_DEMO=1 npx next dev -p 3123, потім python3 tests/starter_e2e.py
# Потрібен Python-пакет playwright і Chrome.
import asyncio, os, sys
from playwright.async_api import async_playwright

BASE = os.environ.get("BASE", "http://localhost:3123")
SHOTS = os.environ.get("SHOTS", "/tmp/")
results = []

def ok(name, cond, extra=""):
    results.append(bool(cond))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{extra}]" if extra and not cond else ""))

STATE = "JSON.parse(localStorage.getItem('budget-demo-v2'))"

async def run(p, kind):
    phone = kind == "phone"
    br = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    opts = dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True) if phone else dict(viewport={"width": 1440, "height": 1000})
    ctx = await br.new_context(**opts, device_scale_factor=2, color_scheme="dark", locale="uk-UA", timezone_id="Europe/Kyiv")
    pg = await ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    btn = lambda name, **k: pg.get_by_role("button", name=name, **k)
    async def shot(name, full=False): await pg.screenshot(path=f"{SHOTS}starter-{kind}-{name}.png", full_page=full)
    async def fits(name):
        w = await pg.evaluate("[document.documentElement.scrollWidth, innerWidth]")
        ok(f"{kind}: {name} без горизонтальної прокрутки", w[0] <= w[1], str(w))

    await pg.goto(BASE + "/finance/plan")
    await pg.evaluate("localStorage.clear(); sessionStorage.clear()")
    await pg.goto(BASE + "/finance/plan")
    await pg.wait_for_selector(".starter:visible")

    # ——— Вибір ———
    ok(f"{kind}: 12 витрат позначено, доповнень жодного", await pg.locator(".starter-chips button[aria-pressed=true]").count() == 12
       and await pg.locator(".starter-opts button[aria-pressed=true]").count() == 0)
    ok(f"{kind}: до підтвердження нічого не збережено", await pg.evaluate(STATE + ".categories.length") == 0)
    await fits("вибір"); await shot("pick")
    await btn("Маю авто").click()
    ok(f"{kind}: «Маю авто» додає дві витрати", await btn("Додати 14 витрат").count() == 1)
    await btn("Пальне", exact=True).click()
    ok(f"{kind}: доповнення можна зняти окремо", await btn("Додати 13 витрат").count() == 1)
    await btn("Маю авто").click(); await btn("Маю авто").click()
    ok(f"{kind}: знову позначене доповнення повертається повністю", await btn("Додати 14 витрат").count() == 1)
    await btn("Донати", exact=True).click()
    await btn("Маю кредит чи розстрочку").click()
    ok(f"{kind}: борг не рахується як витрата", await btn("Додати 13 витрат").count() == 1)
    if phone:
        a, n = await btn("Додати 13 витрат").bounding_box(), await pg.locator(".nav").bounding_box()
        ok("phone: кнопка «Додати» видно над нижнім меню", a["y"] + a["height"] <= n["y"], f"{a} {n}")
    await shot("chosen", True)

    # ——— Додавання ———
    await btn("Додати 13 витрат").click()
    await pg.wait_for_selector("text=План на період")
    st = await pg.evaluate(STATE)
    names = [c["name"] for c in st["categories"]]
    ok(f"{kind}: додано рівно обране", len(names) == 13 and "Пальне" in names and "Донати" not in names, str(names))
    tag = {g["id"]: g["tag"] for g in st["groups"]}
    by = {c["name"]: tag[c["group_id"]] for c in st["categories"]}
    ok(f"{kind}: витрати у своїх категоріях", by["Пальне"] == "variable" and by["Сервіс і страховка авто"] == "required" and by["Кафе й ресторани"] == "wants" and by["Подушка безпеки"] == "savings", str(by))
    ok(f"{kind}: сум немає", not any(x["amount"] for x in st["plans"]))
    await fits("після додавання"); await shot("added", True)

    # ——— Повернення ———
    await btn("Повернутися до вибору").click()
    await pg.wait_for_selector(".starter-opts:visible")
    ok(f"{kind}: повернення прибирає додане й пам'ятає вибір", await pg.evaluate(STATE + ".categories.length") == 0 and await btn("Додати 13 витрат").count() == 1)
    await btn("Додати 13 витрат").click()
    await pg.wait_for_selector("text=План на період")
    await btn("Заповнити борг").click()
    ok(f"{kind}: відкривається форма боргу", await pg.locator("dialog[open]", has_text="Оплата частинами").count() == 1)
    await pg.locator("dialog[open]").get_by_role("button", name="Скасувати").click()
    cell = pg.get_by_label("План: Продукти", exact=True)
    await cell.click(); await cell.fill("5000"); await cell.press("Enter"); await pg.wait_for_timeout(200)
    ok(f"{kind}: з вписаною сумою повернення вже не пропонуємо", await btn("Повернутися до вибору").count() == 0)
    await pg.reload(); await pg.wait_for_selector("text=План на період")
    ok(f"{kind}: після перезавантаження все на місці", await cell.input_value() == "5\u00a0000" and await pg.locator(".starter-note").count() == 0)

    # ——— «Категорії» і «Почати з нуля» ———
    await pg.evaluate("localStorage.clear()")
    await pg.goto(BASE + "/finance/categories")
    await pg.wait_for_selector(".starter:visible")
    await btn("Почати з нуля").click()
    ok(f"{kind}: «Почати з нуля» відкриває форму витрати", await pg.locator("dialog[open]").count() == 1)
    await pg.locator("dialog[open]").get_by_role("button", name="Скасувати").click()
    await btn("Маю тварин").click()
    await btn("Додати 13 витрат").click()
    await pg.wait_for_selector("li[data-item]")
    ok(f"{kind}: набір додається і з «Категорій»", await pg.locator("li[data-item]").count() == 13)
    await fits("категорії")

    # ——— Цілі ———
    await pg.goto(BASE + "/goals")
    await pg.get_by_role("tab", name="Список цілей").click()
    await pg.wait_for_selector(".idea")
    ok(f"{kind}: теми не позначені, створювати нічого", await btn("Обери хоч одну тему").is_disabled())
    await btn("Налагодити сон").click()
    await btn("Гроші").first.click()
    await fits("ідеї цілей"); await shot("goals", True)
    await btn("Створити 2 списки і 1 ціль").click()
    await pg.wait_for_function("document.querySelectorAll('.list-btn').length === 2")
    ok(f"{kind}: списки й ціль створено", await pg.locator(".list-btn b").all_inner_texts() == ["Здоров'я", "Гроші"] and await pg.locator(".goal-title").all_inner_texts() == ["Налагодити сон"])

    # ——— Вішліст ———
    await pg.goto(BASE + "/wishlist")
    await pg.wait_for_selector(".wl-start")
    await btn("День народження").click()
    await fits("вішліст"); await shot("wishlist", True)
    await btn("Створити групу").click()
    await pg.wait_for_selector(".wl-col-name")
    ok(f"{kind}: група з готовою назвою", await pg.locator(".wl-col-name").all_inner_texts() == ["День народження"])
    ok(f"{kind}: без помилок", not errs, str(errs)[:400])
    await br.close()

async def main():
    async with async_playwright() as p:
        await asyncio.gather(run(p, "desktop"), run(p, "phone"))
    print(f"\n{sum(results)}/{len(results)} passed")
    sys.exit(0 if all(results) else 1)

asyncio.run(main())
