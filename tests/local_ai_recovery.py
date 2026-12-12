"""Use fixture servers to verify the two common Windows setup states."""
import os
import shutil
import socket
import tempfile
from threading import Thread
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from unittest.mock import patch
from playwright.sync_api import expect, sync_playwright
from scripts.browser_check import local_server


def run():
    class EmptyOllama(BaseHTTPRequestHandler):
        def do_GET(self):
            assert self.path=="/api/tags"
            self.send_response(200)
            self.send_header("Content-Type","application/json")
            self.end_headers()
            self.wfile.write(b'{"models":[]}')
        def log_message(self, *_):
            pass

    with ThreadingHTTPServer(("127.0.0.1",0),EmptyOllama) as ollama, socket.socket() as down:
        down.bind(("127.0.0.1",0))
        Thread(target=ollama.serve_forever,daemon=True).start()
        try:
            down_url="http://127.0.0.1:"+str(down.getsockname()[1])
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
                cases=(
                  ("http://127.0.0.1:"+str(ollama.server_port),"Ollama is running with no installed models."),
                  (down_url,"No local model server responded."),
                )
                for endpoint,expected in cases:
                    variables={"OLLAMA_BASE_URL":endpoint,"LLAMACPP_BASE_URL":down_url+"/v1"}
                    with patch.dict(os.environ,variables),tempfile.TemporaryDirectory() as temp,local_server(temp) as url:
                        page=browser.new_page()
                        page.goto(url+"/#app/ai-chat")
                        status=page.locator(".in-connection")
                        expect(status).to_contain_text(expected)
                        draft=page.get_by_role("textbox",name="Message",exact=True)
                        draft.fill("Keep my unsent message")
                        draft.press("Enter")
                        expect(page.get_by_role("button",name="Send message",exact=True)).to_be_enabled()
                        expect(draft).to_have_value("Keep my unsent message")
                        page.close()
                        print("PASS",expected)
                browser.close()
        finally:
            ollama.shutdown()


if __name__=="__main__":
    run()
