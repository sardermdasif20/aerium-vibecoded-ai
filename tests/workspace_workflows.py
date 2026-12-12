"""Cross-window workflows for fishing, sandboxed HTML and optional real-model chat."""
import argparse
import os
import shutil
import tempfile

from playwright.sync_api import expect, sync_playwright
from scripts.browser_check import local_server


def run(real_model):
    with tempfile.TemporaryDirectory() as temp, local_server(temp) as url, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH") or shutil.which("chromium"))
        page = browser.new_page(viewport={"width":1440,"height":900})
        page.set_default_timeout(12000)
        crashes=[]
        page.on("pageerror",lambda e:crashes.append(str(e)))
        page.goto(url)
        page.locator(".studio-card").first.wait_for()
        def window(app):
            page.evaluate("app=>location.hash='#app/'+app",app)
            area=page.locator(f'.app-window[data-app="{app}"]:visible')
            area.locator('.app-body > :first-child:not(.loading-text)').wait_for()
            return area
        fish=window("paws-and-tides")
        fish.get_by_role("button",name="Cast line",exact=True).click()
        fish.get_by_role("button",name="Hook fish",exact=True).click()
        for _ in range(4):
            fish.get_by_role("button",name="Reel in",exact=True).click()
        fish.get_by_role("button",name="Keep in aquarium",exact=True).click()
        fish.get_by_text("Added to your aquarium.").wait_for()
        fish.get_by_role("button",name="Close window").click()
        aquarium=window("aquarium")
        aquarium.get_by_text("1 fish in tank",exact=True).wait_for()
        page.reload()
        page.get_by_text("1 fish in tank",exact=True).wait_for()
        aquarium.get_by_role("button",name="Close window").click()
        print("PASS cast, hook, reel, keep and reload aquarium")
        artifact=window("artifacts")
        artifact.get_by_role("textbox",name="HTML source").fill("<h1>Artifact integration proof</h1><script>window.executed=1</script>")
        artifact.get_by_role("button",name="Update preview").click()
        artifact.frame_locator("iframe").get_by_role("heading",name="Artifact integration proof").wait_for()
        assert artifact.frame_locator("iframe").locator("script").count()==0
        assert artifact.locator("iframe").get_attribute("sandbox")==""
        artifact.get_by_role("button",name="Close window").click()
        print("PASS HTML rendered in script-free artifact sandbox")
        if real_model:
            area=window("ai-chat")
            area.get_by_role("button",name="Model settings",exact=True).click()
            area.locator(".in-model select").select_option("llamacpp")
            area.get_by_role("button",name="Discover",exact=True).click()
            area.get_by_text("1 model reported by server").wait_for()
            area.get_by_role("button",name="Close chat settings",exact=True).click()
            area.get_by_role("textbox",name="Message",exact=True).fill("What is 2 + 2? Answer briefly.")
            area.get_by_role("button",name="Send message",exact=True).click()
            page.wait_for_function("""() => [...document.querySelectorAll('.in-bubble.assistant .in-prose')].some(node => node.textContent.trim().length > 0)""")
            expect(area.get_by_role("button",name="Send message",exact=True)).to_be_enabled()
            print("PASS browser chat with real local llama.cpp model")
        else:
            print("SKIP browser chat requires local llama.cpp")
        browser.close()
        if crashes:
            raise AssertionError(crashes)


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--real-model",action="store_true")
    run(cli.parse_args().real_model)
