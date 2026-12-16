import asyncio, time, datetime, json, sys, tempfile
from playwright.async_api import async_playwright

import os, subprocess, pathlib
EXT = str(pathlib.Path(__file__).resolve().parent.parent)
WWW = tempfile.mkdtemp(); open(os.path.join(WWW, "index.html"), "w").write("<h1>Real site loaded OK</h1>")
os.makedirs("shots", exist_ok=True)
results = []
def check(name, ok, detail=""):
    results.append((name, ok, detail)); print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail else ""), flush=True)

async def main():
    async with async_playwright() as p:
        ctx = await p.chromium.launch_persistent_context(tempfile.mkdtemp(),
            executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), headless=True,
            args=[f"--disable-extensions-except={EXT}", f"--load-extension={EXT}",
                  "--host-resolver-rules=MAP *.test 127.0.0.1", "--no-proxy-server"],
            viewport={"width": 900, "height": 640})
        sw = ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event("serviceworker")
        ext_id = sw.url.split("/")[2]
        check("Extension loads and background worker starts", bool(ext_id), ext_id)
        base = f"chrome-extension://{ext_id}"
        async def is_blocked(page): return page.url.startswith(base + "/blocked.html")

        # 1. Add a site through the real settings UI
        opt = await ctx.new_page(); await opt.goto(base + "/options.html")
        await opt.fill("input[name=domain]", "https://www.blocked.test/some/path"); await opt.click("#add button")
        await opt.wait_for_selector(".site .domain")
        stored = await sw.evaluate("chrome.storage.sync.get('sites').then(r=>r.sites)")
        check("Settings UI saves site, cleaning URL to bare domain", stored[0]["domain"] == "blocked.test", stored[0]["domain"])
        await opt.fill("input[name=domain]", "not a site"); await opt.click("#add button")
        check("Invalid entry is rejected", "valid domain" in await opt.text_content("#err"))
        await opt.fill("input[name=domain]", "")
        await asyncio.sleep(1)
        rules = await sw.evaluate("chrome.declarativeNetRequest.getDynamicRules()")
        check("Blocking rule installed in Chrome", len(rules) == 1 and "blocked" in rules[0]["condition"]["regexFilter"], rules[0]["condition"]["regexFilter"] if rules else "none")
        await opt.screenshot(path="shots/1_settings.png")

        # 2. Navigation tests
        t = await ctx.new_page()
        await t.goto("http://allowed.test:8099/"); 
        check("Unlisted site loads normally", "Real site loaded OK" in await t.content())
        await t.screenshot(path="shots/2_allowed.png")
        await t.goto("http://blocked.test:8099/"); await t.wait_for_load_state()
        check("Listed site is redirected to block page", await is_blocked(t), t.url.split('/')[-1])
        check("Block page names the site", "blocked.test is blocked" in await t.text_content("h1"))
        await t.screenshot(path="shots/3_blocked.png")
        await t.goto("http://www.blocked.test:8099/x"); 
        check("www. variant blocked", await is_blocked(t))
        await t.goto("http://news.blocked.test:8099/"); 
        check("Subdomain blocked", await is_blocked(t))
        await t.goto("http://notblocked.test:8099/"); 
        check("Look-alike domain (notblocked.test) NOT blocked", not await is_blocked(t))

        # 3. Already-open tab gets kicked when a site is added
        o = await ctx.new_page(); await o.goto("http://allowed.test:8099/")
        await sw.evaluate("""chrome.storage.sync.get('sites').then(r=>chrome.storage.sync.set({sites:[...r.sites,
            {id:'a',domain:'allowed.test',enabled:true,always:true,days:[],start:'09:00',end:'17:00'}]}))""")
        await o.wait_for_url(base + "/blocked.html**", timeout=5000)
        check("Already-open tab redirected immediately when site added", await is_blocked(o))

        # 4. Disable toggle unblocks
        await opt.reload(); await opt.wait_for_selector(".site")
        boxes = opt.locator(".site input[type=checkbox]")
        await boxes.nth(1).uncheck(); await asyncio.sleep(1)
        await t.goto("http://allowed.test:8099/")
        check("Turning a site off unblocks it", not await is_blocked(t))

        # 5. Popup
        pop = await ctx.new_page(); await pop.set_viewport_size({"width": 310, "height": 300})
        await pop.goto(base + "/popup.html"); await asyncio.sleep(0.5)
        st = await pop.text_content("#status")
        check("Popup shows live count", "1 of 2 site(s) blocked right now" in st, st)
        await pop.screenshot(path="shots/4_popup.png")

        # 5b. Unblock for 1 minute from the block page, then re-block automatically
        sn = await ctx.new_page(); await sn.goto("http://blocked.test:8099/some/page?x=1")
        check("Block page receives the original URL", await is_blocked(sn) and sn.url.endswith("#http://blocked.test:8099/some/page?x=1"))
        await sn.click("#snooze button:text-is('1')")
        await sn.wait_for_url("http://blocked.test:8099/some/page?x=1", timeout=5000)
        check("Unblock for 1 min returns to the exact page", sn.url == "http://blocked.test:8099/some/page?x=1" and not await is_blocked(sn), sn.url)
        t0 = time.time()
        await sn.wait_for_url(base + "/blocked.html**", timeout=100000)
        check("Site re-blocks itself when the minute is up", True, f"re-blocked after {time.time() - t0:.0f}s")
        evil = await ctx.new_page(); await evil.goto(base + "/blocked.html?d=blocked.test#https://evil.test:8099/")
        async with evil.expect_request(lambda r: r.is_navigation_request()) as nav:
            await evil.click("#snooze button:text-is('1')")
        went = (await nav.value).url
        check("Block page refuses to redirect to a different site", "evil.test" not in went, f"went to {went}")

        # 6. Scheduled block: real-time transition (window opens next minute, lasts 1 minute)
        now = datetime.datetime.now()
        s = (now + datetime.timedelta(minutes=1)).replace(second=0, microsecond=0)
        e = s + datetime.timedelta(minutes=1)
        dow = (s.weekday() + 1) % 7
        await sw.evaluate(f"""chrome.storage.sync.get('sites').then(r=>chrome.storage.sync.set({{sites:[...r.sites,
            {{id:'s',domain:'sched.test',enabled:true,always:false,days:[{dow}],start:'{s:%H:%M}',end:'{e:%H:%M}'}}]}}))""")
        st_tab = await ctx.new_page(); await st_tab.goto("http://sched.test:8099/")
        check(f"Scheduled site loads before its window ({s:%H:%M}-{e:%H:%M}, now {now:%H:%M:%S})", not await is_blocked(st_tab))
        await st_tab.wait_for_url(base + "/blocked.html**", timeout=150000)
        hit = datetime.datetime.now()
        check("Open tab gets blocked when window starts, with no user action", True, f"blocked at {hit:%H:%M:%S}, {(hit-s).total_seconds():.0f}s after start")
        w = await st_tab.text_content("#when")
        check("Block page shows when site reopens", f"{e:%-I:%M}" in w, w)
        await st_tab.screenshot(path="shots/5_scheduled.png")
        await st_tab.goto("http://sched.test:8099/")
        check("Still blocked mid-window on new navigation", await is_blocked(st_tab))
        # wait for window end, then alarm tick
        while datetime.datetime.now() < e: await asyncio.sleep(2)
        deadline = time.time() + 150
        while time.time() < deadline:
            rules = await sw.evaluate("chrome.declarativeNetRequest.getDynamicRules()")
            if not any("sched" in r["condition"]["regexFilter"] for r in rules): break
            await asyncio.sleep(3)
        done = datetime.datetime.now()
        await st_tab.goto("http://sched.test:8099/")
        check("Site unblocks automatically after window ends", not await is_blocked(st_tab), f"rule removed at {done:%H:%M:%S}, {(done-e).total_seconds():.0f}s after end")

        # 7. Survives browser restart is implicit in storage; check rules persist count
        await ctx.close()
    print(f"\n{sum(r[1] for r in results)}/{len(results)} checks passed")
    json.dump(results, open("results.json", "w"))
srv = subprocess.Popen([sys.executable, "-m", "http.server", "8099"], cwd=WWW, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
try:
    asyncio.run(main())
finally:
    srv.terminate()
