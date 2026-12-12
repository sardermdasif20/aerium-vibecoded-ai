"""Reproduce the mixed-version Settings failure and verify the upgraded module URLs."""
import shutil
import tempfile
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from scripts.browser_check import local_server

ROOT=Path(__file__).resolve().parents[1]
RELEASE_QUERY="?v=1.4.2"


def run():
    with tempfile.TemporaryDirectory() as temp, local_server(temp) as url, sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
        context=browser.new_context(service_workers="block")
        page=context.new_page()
        page.set_default_timeout(10000)
        mixed=True
        versions=[]
        def serve(route):
            path=route.request.url.removeprefix(url)
            if path=="/core/themes.js":
                original=(ROOT/"web/core/themes.js").read_text()
                stale=original.replace("export const editions=", "const editions=")
                route.fulfill(content_type="text/javascript",body=stale)
            elif mixed and path in {"/","/core/desktop.js","/modules/system/index.js"}:
                filename="index.html" if path=="/" else path.lstrip("/")
                route.fulfill(content_type="text/html" if path=="/" else "text/javascript",
                              body=(ROOT/"web"/filename).read_text().replace(RELEASE_QUERY,""))
            else:
                versions.append(path)
                route.continue_()
        context.route(url+"/**",serve)
        page.goto(url+"/#app/settings")
        expect(page.get_by_text("Could not open Settings",exact=True)).to_be_visible()
        expect(page.get_by_text("does not provide an export named 'editions'",exact=False)).to_be_visible()
        print("Reproduced missing Settings export with an older theme module.")
        mixed=False
        page.reload()
        window=page.locator('.app-window[data-app="settings"]:visible')
        expect(window.get_by_role("heading",name="Settings",exact=True)).to_be_visible()
        window.get_by_role("button",name="Dark Fantasy",exact=True).click()
        expect(page.locator("html")).to_have_attribute("data-edition","fantasy")
        assert "/core/themes.js"+RELEASE_QUERY in versions
        assert "/modules/system/index.js"+RELEASE_QUERY in versions
        print("Fixed version opens Settings and applies Dark Fantasy while the unversioned copy stays stale.")
        browser.close()


if __name__=="__main__":
    run()
