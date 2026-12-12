"""Verify manual and system-driven appearance at runtime and after reload."""
import shutil
import tempfile
from playwright.sync_api import expect, sync_playwright
from scripts.browser_check import local_server


def run():
    with tempfile.TemporaryDirectory() as temp, local_server(temp) as url, sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
        page=browser.new_page(color_scheme="light")
        page.goto(url+"/#app/theme-studio")
        shell=page.locator("html")
        window=page.locator('.app-window[data-app="theme-studio"]:visible')
        control=window.get_by_role("combobox",name="Appearance mode",exact=True)
        window.get_by_role("button",name="Dark Fantasy",exact=True).click()
        control.select_option("Light")
        expect(shell).to_have_attribute("data-tone","light")
        panel=window.locator(".sys-box").first
        light=panel.evaluate("e=>getComputedStyle(e).backgroundColor")
        control.select_option("Dark")
        expect(shell).to_have_attribute("data-tone","dark")
        assert panel.evaluate("e=>getComputedStyle(e).backgroundColor")!=light
        expect(shell).to_have_attribute("data-theme","Dark Fantasy")
        control.select_option("System")
        expect(shell).to_have_attribute("data-tone","light")
        page.emulate_media(color_scheme="dark")
        expect(shell).to_have_attribute("data-tone","dark")
        page.reload()
        expect(control).to_have_value("System")
        expect(shell).to_have_attribute("data-tone","dark")
        window.get_by_role("button",name="Aero Paradise",exact=True).click()
        expect(shell).to_have_attribute("data-edition","aero-dark")
        page.emulate_media(color_scheme="light")
        expect(shell).to_have_attribute("data-tone","light")
        expect(shell).to_have_attribute("data-theme","Aero Paradise")
        print("PASS Light, Dark and live Follow system across Fantasy and Aero, with reload persistence")
        browser.close()


if __name__=="__main__":
    run()
