"""Reproduce the failed-to-fetch chat screen and verify reconnection."""
import shutil
import tempfile
from playwright.sync_api import expect, sync_playwright
from scripts.browser_check import local_server


def run():
    with tempfile.TemporaryDirectory() as temp,local_server(temp) as url,sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
        context=browser.new_context()
        page=context.new_page()
        page.set_default_timeout(12000)
        page.goto(url+"/#app/ai-chat")
        expect(page.get_by_role("textbox",name="Message",exact=True)).to_be_visible()
        page.evaluate("navigator.serviceWorker.ready")
        page.wait_for_function("Boolean(navigator.serviceWorker.controller)")
        context.set_offline(True)
        page.reload()
        expect(page.get_by_role("heading",name="AERIUM’s local service is unavailable")).to_be_visible()
        expect(page.get_by_text("Failed to fetch",exact=True)).to_have_count(0)
        context.set_offline(False)
        page.get_by_role("button",name="Retry connection",exact=True).click()
        expect(page.get_by_role("textbox",name="Message",exact=True)).to_be_visible()
        print("PASS cached chat opens offline, explains the local address, and retries online")
        page.route("**/api/intelligence/providers",lambda route:route.abort("failed"))
        page.reload()
        expect(page.get_by_role("heading",name="Chat data couldn’t load")).to_be_visible()
        page.unroute("**/api/intelligence/providers")
        page.get_by_role("button",name="Retry connection",exact=True).click()
        expect(page.get_by_role("textbox",name="Message",exact=True)).to_be_visible()
        print("PASS a rejected chat fetch can be retried while the workspace is still healthy")
        browser.close()


if __name__=="__main__":
    run()
