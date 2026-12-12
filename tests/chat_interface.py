"""Verify the chat shell in desktop, mobile, and dark mode."""
import shutil
import tempfile
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from scripts.browser_check import local_server


def run():
    with tempfile.TemporaryDirectory() as temp, local_server(temp) as url, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        for width,height,scheme in ((1440,900,"light"),(390,844,"light"),(1280,720,"dark")):
            page=browser.new_page(viewport={"width":width,"height":height},color_scheme=scheme,reduced_motion="reduce")
            page.set_default_timeout(10000)
            failures=[]
            page.on("pageerror",lambda error:failures.append(str(error)))
            page.goto(url+"/#app/ai-chat")
            chat=page.locator('.app-window[data-app="ai-chat"]')
            draft=chat.get_by_role("textbox",name="Message",exact=True)
            expect(draft).to_be_in_viewport()
            expect(chat.get_by_role("heading",name="What are we working on?")).to_be_visible()
            # Settings is a dialog, and the composer remains in the workspace.
            expect(chat.get_by_role("dialog",name="Chat settings")).to_have_count(0)
            chat.get_by_role("button",name="Chat settings",exact=True).click()
            dialog=chat.get_by_role("dialog",name="Chat settings")
            expect(dialog).to_be_visible()
            expect(dialog.get_by_text("Advanced options",exact=True)).to_be_visible()
            page.keyboard.press("Escape")
            expect(dialog).to_have_count(0)
            expect(draft).to_be_in_viewport()
            if width<740:
                history=chat.get_by_role("button",name="Chat history",exact=True)
                history.click()
                expect(history).to_have_attribute("aria-expanded","true")
                expect(chat.get_by_role("searchbox",name="Search conversations")).to_be_visible()
                chat.get_by_role("button",name="New chat",exact=True).click()
                expect(history).to_have_attribute("aria-expanded","false")
                expect(draft).to_be_focused()
            chat.get_by_role("button",name="Make a plan",exact=True).click()
            expect(draft).to_have_value("Break this goal into practical steps: ")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            axe=Path("node_modules/axe-core/axe.min.js")
            if axe.exists():
                page.evaluate(axe.read_text())
                violations=page.evaluate("""async()=>{const r=await axe.run(document.querySelector('.chat-workspace'),{runOnly:['color-contrast','button-name','label']});return r.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])}""")
                assert not violations,violations
            if width==1440:
                value={"id":"long-conversation", "title":"Long conversation","messages":[
                    {"role":"user" if i%2==0 else "assistant","content":f"Message {i} "+("with enough text to occupy space. "*10)}
                    for i in range(32)]}
                reply=page.request.put(url+"/api/store/conversations/long-conversation",headers={"X-Aerium-Request":"workspace"},data={"value":value})
                assert reply.ok
                page.reload()
                chat.get_by_role("button",name="Long conversation",exact=True).click()
                transcript=chat.get_by_role("region",name="Conversation messages")
                expect(transcript.get_by_text("Message 31",exact=False)).to_be_visible()
                assert transcript.evaluate("e=>e.scrollHeight>e.clientHeight")
                transcript.evaluate("e=>e.scrollTop=0")
                expect(draft).to_be_in_viewport()
            assert not failures,failures
            print(f"PASS {width}×{height} {scheme} composer, shortcuts, settings and accessibility")
            page.close()
        browser.close()


if __name__=="__main__":
    run()
