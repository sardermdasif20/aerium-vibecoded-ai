"""Model downloading, integrity and the local context fallback."""
import hashlib
from pathlib import Path
import tempfile
import unittest

import httpx

from services.intelligence.portable_model import fetch


class ModelDownload(unittest.TestCase):
    def setUp(self):
        temporary=tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.part=Path(temporary.name)/"weights.part"
        self.model=b"abcd"*12
        self.sha=hashlib.sha256(self.model).hexdigest()

    def retrieve(self, handler):
        with httpx.Client(transport=httpx.MockTransport(handler)) as client:
            fetch("https://example.test/weights",self.part,len(self.model),self.sha,http=client)

    def test_resume_verified_range(self):
        self.part.write_bytes(self.model[:7])
        def handler(request):
            self.assertEqual(request.headers["Range"],"bytes=7-")
            return httpx.Response(206,content=self.model[7:],headers={"Content-Range":f"bytes 7-{len(self.model)-1}/{len(self.model)}"})
        self.retrieve(handler)
        self.assertEqual(self.part.read_bytes(),self.model)

    def test_server_ignores_range_safely(self):
        self.part.write_bytes(self.model[:7])
        self.retrieve(lambda _:httpx.Response(200,content=self.model))
        self.assertEqual(self.part.read_bytes(),self.model)

    def test_wrong_hash_discarded(self):
        with self.assertRaisesRegex(ValueError,"checksum"):
            self.retrieve(lambda _:httpx.Response(200,content=b"q"*len(self.model)))
        self.assertFalse(self.part.exists())

    def test_short_download_kept_for_resume(self):
        with self.assertRaisesRegex(ValueError,"stopped early"):
            self.retrieve(lambda _:httpx.Response(200,content=self.model[:7]))
        self.assertEqual(self.part.read_bytes(),self.model[:7])

    def test_portable_routes_and_publish(self):
        import time
        from unittest.mock import patch
        from fastapi.testclient import TestClient
        from services.core.app import app
        from services.intelligence import portable_model

        def write_partial(url, partial, expected, digest):
            partial.write_bytes(self.model)

        home=self.part.parent
        with patch.dict("os.environ",{"AERIUM_DATA_DIR":str(home),"AERIUM_PORTABLE_MODEL_MANAGER":"1"}), \
             patch.multiple(portable_model,SIZE=len(self.model),SHA256=self.sha,fetch=write_partial), \
             TestClient(app,base_url="http://localhost") as client:
            response=client.get("/api/intelligence/portable-model")
            assert response.status_code==200
            assert not response.json()["installed"]
            response=client.post("/api/intelligence/portable-model/install",headers={"X-Aerium-Request":"workspace"},json={})
            assert response.status_code==202 and response.json()["accepted"]
            for _ in range(50):
                info=client.get("/api/intelligence/portable-model").json()
                if info["installed"]:
                    break
                time.sleep(.02)
            assert info["restart_required"]
            assert portable_model.target().read_bytes()==self.model
