"""Reproducible browser and layout checks using a fresh, disposable workspace."""
import argparse
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from contextlib import contextmanager
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
VIEWPORTS=[(1920,1080),(1440,900),(1280,720),(1024,768),(768,1024),(390,844)]


@contextmanager
def local_server(temp):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1",0))
        port=sock.getsockname()[1]
    url=f"http://127.0.0.1:{port}"
    env={**os.environ,"AERIUM_DATA_DIR":str(Path(temp)/"data"),"AERIUM_PORT":str(port),"AERIUM_HOST":"127.0.0.1"}
    with open(Path(temp)/"server.log","w") as log:
        proc=subprocess.Popen([sys.executable,"run.py"],cwd=ROOT,env=env,stdout=log,stderr=log)
        try:
            for _ in range(120):
                if proc.poll() is not None:
                    raise RuntimeError("Server startup failed. "+(Path(temp)/"server.log").read_text())
                try:
                    with urllib.request.urlopen(url+"/api/health",timeout=1) as r:
                        if r.status==200:break
                except OSError:time.sleep(.12)
            else:raise TimeoutError("Server readiness timeout")
            yield url
        finally:
            proc.terminate()
            proc.wait(timeout=12)


def check(url,out,all_apps,modules):
    result={"viewports":[],"checks":[],"applications":[],"errors":[]}
    with sync_playwright() as pw:
        exe=os.environ.get("CHROMIUM_PATH") or shutil.which("chromium") or shutil.which("google-chrome")
        browser=pw.chromium.launch(executable_path=exe)
        ctx=browser.new_context(viewport={"width":1440,"height":900},accept_downloads=True)
        page=ctx.new_page()
        page.set_default_timeout(10000)
        page.on("pageerror",lambda e:result["errors"].append(str(e)))
        t=time.perf_counter()
        page.goto(url)
        page.locator(".studio-card").first.wait_for()
        page.evaluate("document.fonts.ready")
        result["cold_navigation_to_studios_ms"]=round((time.perf_counter()-t)*1000)
        def done(name):result["checks"].append(name)
        def open_app(id):
            page.evaluate("id=>location.hash='#app/'+id",id)
            section=page.locator(".app-window[data-app="+json.dumps(id)+"]:visible")
            section.locator(".app-body").wait_for()
            section.locator(".app-body > :first-child:not(.loading-text)").wait_for()
            return section
        def close_app():
            page.locator('.app-window:visible').last.get_by_role('button',name='Close window',exact=True).click()
        for width,height in VIEWPORTS:
            page.set_viewport_size({"width":width,"height":height})
            page.wait_for_timeout(240)
            overflow=page.evaluate("document.documentElement.scrollWidth>innerWidth")
            assert not overflow,(width,"page overflow")
            if out:page.screenshot(path=str(out/f"overview-{width}.png"))
            result["viewports"].append(f"{width}×{height}")
        done("Six responsive home layouts without horizontal page overflow")
        page.get_by_role("button",name="Toggle navigation").click()
        page.locator('#rail').get_by_role("button",name="App library").click()
        page.get_by_role('searchbox',name='Find an application').fill('Paws')
        assert page.locator('.lib-card').count()==1
        done("Mobile navigation and filtered library")
        page.set_viewport_size({"width":1440,"height":900})
        page.keyboard.press("Control+k")
        page.get_by_role("searchbox",name="Search apps and saved records").fill("Theme Studio")
        page.get_by_role("dialog").get_by_role("button",name="Theme Studio").click()
        page.locator("#windows").get_by_role("button",name="Midnight Aero",exact=True).click()
        page.wait_for_function("document.documentElement.dataset.theme==='Midnight Aero'")
        page.wait_for_timeout(220)
        page.reload()
        page.locator("#windows").get_by_role("button",name="Midnight Aero",exact=True).wait_for()
        assert page.locator("html").get_attribute("data-theme")=="Midnight Aero"
        assert page.locator("#windows").get_by_role("button",name="Midnight Aero",exact=True).get_attribute("aria-pressed")=="true"
        done("Keyboard app search, theme persistence and restored open window")
        page.locator("#windows").get_by_role("button",name="Aero Paradise",exact=True).click()
        page.get_by_role("button",name="Snap left",exact=True).click()
        assert page.locator(".app-window:visible").bounding_box()["width"]<900
        page.get_by_role("button",name="Minimize window",exact=True).click()
        assert page.locator('.app-window:visible').count()==0
        page.locator('#dockbar').get_by_role('button',name='Theme Studio',exact=True).click()
        page.get_by_role('button',name='Maximize or restore',exact=True).click()
        close_app()
        done("Window snapping, minimizing, restoring, maximizing and closing")
        open_app('settings')
        page.get_by_role('combobox',name='Motion',exact=True).select_option('Reduced')
        assert page.locator("html").get_attribute("data-motion")=="Reduced"
        assert not page.get_by_role('checkbox',name='Interface sounds',exact=True).is_checked()
        page.get_by_role('checkbox',name='Interface sounds',exact=True).check()
        assert page.get_by_role('button',name='Mute interface sounds').count()==1
        page.get_by_role('checkbox',name='Interface sounds',exact=True).uncheck()
        close_app()
        done("Reduced motion and explicit sound opt-in with mute")
        open_app('settings')
        page.get_by_role('textbox',name='New desktop name',exact=True).fill('Fieldwork')
        page.get_by_role('button',name='Create desktop',exact=True).click()
        assert page.get_by_role('combobox',name='Virtual desktop',exact=True).input_value()=='Fieldwork'
        assert page.locator('.app-window:visible').count()==0
        page.get_by_role('combobox',name='Virtual desktop',exact=True).select_option('Personal')
        page.locator('.app-window[data-app="settings"]:visible').wait_for()
        close_app()
        done("Virtual desktops maintain separate visible windows")
        open_app("extension-manager")
        page.get_by_role('button',name='Install Field notes').click()
        page.get_by_role('button',name='Cancel',exact=True).click()
        assert page.get_by_role('button',name='Field notes',exact=True).count()==0
        page.get_by_role('button',name='Install Field notes').click()
        page.get_by_role('button',name='Approve & install').click()
        page.get_by_role('button',name='Field notes',exact=True).click()
        page.get_by_role('checkbox',name='Record an observation').check()
        close_app()
        close_app()
        done('Extension approval, cancellation, installation and scoped persistence')
        page.evaluate("location.hash='#overview'")
        page.wait_for_timeout(300)
        axe=ROOT/'node_modules'/'axe-core'/'axe.min.js'
        if axe.exists():
            page.evaluate(axe.read_text())
            violations=page.evaluate("""async()=>{const r=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']});return r.violations.map(v=>({id:v.id,impact:v.impact,targets:v.nodes.map(n=>n.target)}))}""")
            result['home_axe_violations']=violations
        page.evaluate("navigator.serviceWorker.ready")
        page.reload()
        page.locator(".studio-card").first.wait_for()
        page.wait_for_function("Boolean(navigator.serviceWorker.controller)")
        ctx.set_offline(True)
        page.reload()
        page.locator(".studio-card").first.wait_for()
        assert page.get_by_text("Storage unavailable",exact=True).count()==1
        ctx.set_offline(False)
        page.reload()
        page.locator(".studio-card").first.wait_for()
        done("Cached desktop starts with no service access")
        if all_apps or modules:
            apps=json.loads((ROOT/'web'/'registry.json').read_text())
            for app in apps:
                if modules and app['module'] not in modules:
                    continue
                try:
                    win=open_app(app['id'])
                    win.locator('.app-body > :first-child').wait_for()
                    page.wait_for_timeout(180)
                    bad=win.locator('.app-failure')
                    if bad.count():raise AssertionError(bad.inner_text())
                    if not win.locator(".app-body").inner_text().strip():raise AssertionError("Empty route")
                    if out:win.screenshot(path=str(out/(app['id']+'.png')),timeout=7000)
                    result['applications'].append(app['id'])
                except Exception as exc:result['errors'].append(app['id']+' — '+str(exc)[:280])
                finally:
                    if page.locator('.app-window:visible').count():close_app()
        browser.close()
    return result


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--all-apps",action="store_true")
    cli.add_argument("--module",action="append",default=[],help="Open routes for the named module; repeatable")
    cli.add_argument("--output",type=Path,help="Directory for browser screenshots and report")
    args=cli.parse_args()
    if args.output:args.output.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory() as temp,local_server(temp) as url:
        result=check(url,args.output,args.all_apps,args.module)
    report=json.dumps(result,indent=2,ensure_ascii=False)
    if args.output:(args.output/'report.json').write_text(report)
    print(report)
    if result["errors"] or result.get("home_axe_violations"):
        raise SystemExit(1)
