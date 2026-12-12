"""Verify all full themes restyle the app chrome without wallpaper."""
import argparse
import os
import shutil
import tempfile
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from scripts.browser_check import local_server

THEMES = {"Monochrome Lime":"lime","Dark Fantasy":"fantasy","Solar Dunes":"solar"}
SURFACES = {
    "ai-chat": (".in-chat-body", ".chat-top h2", ".chat-model"),
    "writer": (".pro-paper", ".pro-mast h2", ".pro-doc-title"),
    "tasks": (".lf-panel", ".lf-intro .lf-kicker", ".lf-app input"),
    "electronics-studio": (".hw", ".hw-hero h2", ".hw button"),
    "video-studio": (".cr-side", ".cr-head h2", ".cr-shell button"),
    "paws-and-tides": (".wl", ".wl-title h2", ".wl-main"),
    "settings": (".sys-box", ".sys-title h1", ".sys-box select"),
}

def run(out):
    def path(name):
        return str(out / (name + ".png"))

    with tempfile.TemporaryDirectory() as temp, local_server(temp) as url, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH") or shutil.which("chromium"))
        page = browser.new_page(viewport={"width":1440,"height":920},reduced_motion="reduce")
        page.set_default_timeout(12000)
        problems=[]
        page.on("pageerror", lambda e: problems.append(str(e)))
        page.goto(url)
        page.locator(".studio-card").first.wait_for()

        def app(slug):
            page.locator('body[data-ready="true"]').wait_for()
            page.evaluate("slug=>location.hash='#app/'+slug",slug)
            window=page.locator(f'.app-window[data-app="{slug}"]:visible')
            window.locator(".app-body > :first-child:not(.loading-text)").wait_for()
            return window

        def close(window):
            window.get_by_role("button",name="Close window",exact=True).click()

        def style(node):
            return node.evaluate("e=>{const s=getComputedStyle(e);return [s.backgroundColor,s.color,s.fontFamily,s.borderRadius]}")

        samples={}
        for name,slug in THEMES.items():
            w=app("theme-studio")
            w.get_by_role("button",name=name,exact=True).click()
            expect(page.locator("html")).to_have_attribute("data-edition",slug)
            toggle=w.get_by_role("checkbox",name="Show wallpaper",exact=True)
            toggle.uncheck()
            expect(page.locator("html")).to_have_attribute("data-wallpaper","off")
            close(w)
            page.get_by_role("button",name="Aerium home").click()
            assert ".webp" not in page.locator(".hero-image").evaluate("e=>getComputedStyle(e).backgroundImage")
            if out: page.screenshot(path=path(slug+"-desktop"))
            axe=Path("node_modules/axe-core/axe.min.js")
            if axe.is_file():
                if not page.evaluate("Boolean(window.axe)"):page.evaluate(axe.read_text())
                violations=page.evaluate("""async()=>{const r=await axe.run(document,{runOnly:['color-contrast']});return r.violations.flatMap(v=>v.nodes.map(n=>n.target.join(' ')))}""")
                assert not violations,(name,violations)
            for app_id, selectors in SURFACES.items():
                w=app(app_id)
                first,heading,field=(w.locator(s + ":visible").first for s in selectors)
                for target in (first,heading,field): target.wait_for()
                samples.setdefault(app_id,[]).append((style(first),style(heading),style(field)))
                if out and app_id in {"ai-chat","writer","paws-and-tides"}: page.screenshot(path=path(slug+"-"+app_id))
                close(w)
            page.reload()
            expect(page.locator("html")).to_have_attribute("data-edition",slug)
            expect(page.locator("html")).to_have_attribute("data-wallpaper","off")
            print("PASS",name,"across seven apps with wallpaper disabled")
        for app_id,result in samples.items():
            assert len({tuple(x[0][:2]) for x in result})==3, (app_id,"surfaces or text did not change",result)
            assert len({x[1][2] for x in result})==3, (app_id,"heading font did not change",result)
            assert len({tuple(x[2][:2]) for x in result})==3, (app_id,"controls did not change",result)
        page.set_viewport_size({"width":390,"height":844})
        mobile=app("ai-chat")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if out:page.screenshot(path=path("solar-mobile-chat"))
        close(mobile)
        assert not problems, problems
        browser.close()

if __name__ == "__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--output",type=Path)
    args=cli.parse_args()
    if args.output:args.output.mkdir(parents=True,exist_ok=True)
    run(args.output)
