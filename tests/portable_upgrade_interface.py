"""Verify the download and restart flow with browser fixtures."""
import shutil
import tempfile
from playwright.sync_api import expect, sync_playwright
from scripts.browser_check import local_server


def run():
    with tempfile.TemporaryDirectory() as temp,local_server(temp) as url,sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
        page=browser.new_page(viewport={"width":390,"height":844})
        state={"available":True,"active":"starter","name":"Qwen2.5 1.5B Instruct","bytes":924455968,
               "downloaded":0,"installed":False,"downloading":False,"restart_required":False}
        page.route("**/api/intelligence/portable-model",lambda route:route.fulfill(json=state))
        def install(route):
            state.update(downloading=True,downloaded=460000000)
            route.fulfill(status=202,json={"accepted":True})
        page.route("**/api/intelligence/portable-model/install",install)
        page.goto(url+"/#app/ai-chat")
        page.get_by_role("button",name="Improve local AI",exact=True).click()
        dialog=page.get_by_role("dialog",name="Chat settings")
        dialog.get_by_role("button",name="Download better model",exact=True).click()
        expect(dialog.get_by_role("progressbar",name="Local model download progress")).to_be_visible()
        state.update(downloading=False,downloaded=924455968,installed=True,restart_required=True)
        expect(dialog.get_by_text("Download complete.",exact=False)).to_be_visible()
        page.keyboard.press("Escape")
        expect(page.get_by_role("button",name="Model ready",exact=True)).to_be_visible()
        state.update(active="quality",restart_required=False)
        page.reload()
        expect(page.locator(".chat-quality-card")).to_be_attached()
        page.get_by_role("button",name="Model settings",exact=True).click()
        expect(dialog.get_by_text("Qwen2.5 1.5B Instruct is running locally.")).to_be_visible()
        browser.close()
        print("PASS model upgrade controls, progress, restart guidance and installed status")


if __name__=="__main__":
    run()
