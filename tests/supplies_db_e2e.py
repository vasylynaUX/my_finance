"""«Запаси» зі справжнім клієнтом Supabase: збереження, архів, відмова бази, база без міграції.
Потрібні fake_supabase.mjs і сайт, налаштований на нього, як для access_e2e.py (див. README)."""
import asyncio, io, json, sys, urllib.request, zipfile
from playwright.async_api import async_playwright

BASE, FAKE = "http://localhost:3200", "http://127.0.0.1:54999"
results = []
def ok(name, cond, extra=""):
    results.append(bool(cond)); print(("PASS " if cond else "FAIL ") + name + (f"  [{extra}]" if not cond else ""))
def db(t): return json.load(urllib.request.urlopen(FAKE + "/_state"))["db"].get(t, [])

async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        c = await br.new_context(locale="uk-UA", timezone_id="Europe/Kyiv", viewport={"width": 1280, "height": 900})
        pg = await c.new_page(); pg.set_default_timeout(10000)
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(BASE + "/login"); await pg.locator('input[type="email"]').fill("owner@example.com"); await pg.locator('input[type="password"]').fill("owner-pass-1"); await pg.keyboard.press("Enter")
        await pg.wait_for_url("**/finance/**")
        await pg.goto(BASE + "/finance/supplies")
        dlg, toast = pg.locator("dialog[open]"), pg.locator(".toast")
        await pg.get_by_role("button", name="Додати свою річ").click()
        await dlg.get_by_label("Що це").fill("Кава"); await dlg.get_by_label("Ціна, ₴").fill("320"); await dlg.get_by_label("Приблизно вистачає").fill("5")
        await dlg.get_by_role("button", name="Зберегти").click(); await dlg.wait_for(state="detached")
        s, k = db("supplies"), db("supply_packs")
        ok("річ і упаковка в базі", len(s) == 1 and s[0]["name"] == "Кава" and len(k) == 1 and k[0]["supply_id"] == s[0]["id"], str((s, k)))
        await pg.reload(); await pg.get_by_role("button", name="Кава", exact=True).wait_for(); ok("після перезавантаження на місці", True)

        await pg.route("**/rest/v1/supply_packs*", lambda r: r.fulfill(status=500, json={"message": "збій"}) if r.request.method == "PATCH" else r.continue_())
        await pg.get_by_role("button", name="Закінчилось: Кава").click(); await dlg.get_by_role("button", name="Зберегти").click()
        await toast.get_by_text("Не вдалося зберегти").wait_for()
        ok("база відмовила: діалог лишився, дані як були", await dlg.count() == 1 and db("supply_packs")[0].get("finished_on") is None)
        await pg.unroute("**/rest/v1/supply_packs*")
        await dlg.get_by_role("button", name="Зберегти").click(); await dlg.wait_for(state="detached")
        k = db("supply_packs"); ok("друга спроба вдалась", len(k) == 2 and sum(1 for x in k if x["finished_on"]) == 1, str(k))

        await pg.goto(BASE + "/account")
        async with pg.expect_download() as d: await pg.get_by_role("button", name="Завантажити").first.click()
        t = json.loads(zipfile.ZipFile(io.BytesIO(open(await (await d.value).path(), "rb").read())).read("data.json"))["tables"]
        ok("запаси є в архіві даних", len(t.get("supplies", [])) == 1 and len(t.get("supply_packs", [])) == 2, str(t.keys()))

        await pg.route("**/rest/v1/suppl*", lambda r: r.fulfill(status=404, json={"message": "Could not find the table 'public.supplies' in the schema cache"}))
        await pg.goto(BASE + "/finance/supplies"); await pg.get_by_text("20261227000000_supplies.sql").wait_for(); ok("без міграції сторінка каже, що зробити", True)
        await pg.goto(BASE + "/finance/plan"); await pg.get_by_text("Період ще не заповнений").or_(pg.locator(".plan-grid")).first.wait_for()
        ok("без міграції «План» працює", await pg.locator(".sp-hint").count() == 0)
        ok("без помилок на сторінках", not errs, "; ".join(errs)[:400])
        await br.close()
    print(f"\n{sum(results)}/{len(results)}"); sys.exit(0 if all(results) else 1)
asyncio.run(main())
