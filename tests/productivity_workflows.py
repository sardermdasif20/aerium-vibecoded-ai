"""Run upgrade workflows with a real, already running Ollama or llama.cpp instance."""
import shutil
import tempfile
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from scripts.browser_check import local_server


def run():
    with tempfile.TemporaryDirectory() as temp, local_server(temp) as url, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        page = browser.new_page(viewport={"width":1440,"height":900})
        page.set_default_timeout(25000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url + "/#app/ai-chat")

        def window(app):
            page.evaluate("app=>location.hash='#app/'+app", app)
            section = page.locator(f'.app-window[data-app="{app}"]:visible')
            section.locator('.app-body > :first-child:not(.loading-text)').wait_for()
            return section

        chat = window("ai-chat")
        expect(chat.locator(".in-connection")).to_have_text("Local model connected.")
        draft = chat.get_by_role("textbox", name="Message", exact=True)
        draft.fill("In one short sentence, explain what a project plan is.")
        draft.press("Enter")
        more=chat.locator(".in-bubble.assistant").get_by_label("More message actions",exact=True).last
        more.wait_for(timeout=60000)
        more.click()
        chat.get_by_role("button", name="Create task", exact=True).click()
        chat.get_by_label("Task title", exact=True).fill("Review project plan")
        chat.get_by_role("button", name="Save task", exact=True).click()
        expect(chat.get_by_role("button", name="Save task", exact=True)).to_have_count(0)
        chat.get_by_role("button", name="Send to Writer", exact=True).click()
        writer = page.locator('.app-window[data-app="writer"]:visible')
        writer.get_by_text("AI Drafts (1)", exact=True).click()
        writer.get_by_role("button", name="Import draft", exact=True).click()
        expect(writer.get_by_text("AI draft imported as an editable document.")).to_be_visible()
        writer.get_by_role("button", name="Close window", exact=True).click()
        chat.get_by_role("button", name="Close window", exact=True).click()
        hub = window("productivity-hub")
        expect(hub.get_by_text("Review project plan", exact=True)).to_be_visible()
        hub.get_by_role("button", name="Complete task", exact=True).click()
        expect(hub.get_by_text("No open tasks.")).to_be_visible()
        hub.get_by_role("button", name="Close window", exact=True).click()
        print("PASS automatic local model discovery, streaming answer, task, Writer draft and Productivity Hub")
        for name in ("Monochrome Lime", "Dark Fantasy", "Solar Dunes"):
            theme = window("theme-studio")
            theme.get_by_role("button", name=name, exact=True).click()
            expect(page.locator("html")).to_have_attribute("data-theme", name)
            page.wait_for_function("""theme=>fetch(getComputedStyle(document.querySelector('.hero-image')).backgroundImage.slice(5,-2)).then(r=>r.ok)""", arg=name)
            page.reload()
            expect(page.locator("html")).to_have_attribute("data-theme", name)
            page.locator('.app-window[data-app="theme-studio"]:visible').get_by_role("button", name="Close window", exact=True).click()
            print("PASS wallpaper and persisted theme", name)
        assert not errors, errors
        browser.close()


if __name__ == "__main__":
    run()
