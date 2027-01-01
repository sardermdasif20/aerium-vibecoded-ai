from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import tempfile
import sqlite3
from contextlib import closing
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from services.core.app import app
from scripts.backup import create,restore
H={"X-Aerium-Request":"workspace"}


class Workspace(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.directory=Path(self.temp.name)/"data"
        self.env=patch.dict("os.environ",{"AERIUM_DATA_DIR":str(self.directory)})
        self.env.start()
        self.addCleanup(self.env.stop)
        self.client=TestClient(app,base_url="http://localhost",headers=H)
        self.client.__enter__()
        self.addCleanup(self.client.__exit__,None,None,None)
    def write(self,key,value):
        return self.client.put("/api/store/project/"+key,json={"value":value})
    def test_startup(self):
        self.assertEqual(self.client.get("/api/health").json()["status"],"ready")
        self.assertIn("AERIUM",self.client.get("/").text.upper())
        self.assertEqual(self.client.get("/.env").status_code,404)
    def test_request_boundaries(self):
        self.assertEqual(self.client.get("/api/backup",headers={"Host":"foreign.invalid"}).status_code,400)
        for headers in [{"Origin":"https://external.invalid"},{"X-Aerium-Request":""}]:
            self.assertEqual(self.client.put("/api/store/test/x",json={"value":3},headers=headers).status_code,403)
        self.assertEqual(self.client.put("/api/store/$bad/x",json={"value":3}).status_code,422)
    def test_versions_delete_and_recovery(self):
        self.write("paper",{"revision":"A"})
        self.write("paper",{"revision":"B"})
        hist=self.client.get("/api/history").json()["items"]
        self.assertEqual(len(hist),2)
        self.client.post(f"/api/history/{hist[-1]['id']}/restore",json={}).raise_for_status()
        row=self.client.get("/api/store/project/paper").json()
        self.assertEqual((row["revision"],row["value"]),(3,{"revision":"A"}))
        self.client.delete("/api/store/project/paper").raise_for_status()
        self.assertEqual(self.client.get("/api/history").json()["items"],[])
    def test_transactional_backup(self):
        self.write("base",3)
        backup=self.client.get("/api/backup").json()
        backup["records"].append({"namespace":"project","key":"next","value":4})
        self.assertEqual(self.client.post("/api/backup",json=backup).json(),{"imported":2})
        backup["records"][0]["value"]=5
        backup["records"].append(backup["records"][0])
        self.assertEqual(self.client.post("/api/backup",json=backup).status_code,422)
        self.assertEqual(self.client.get("/api/store/project/base").json()["value"],3)
    def test_concurrent_revision_guards(self):
        self.write("item",0)
        def save(value):
            return self.client.put("/api/store/project/item",json={"value":value,"expected_revision":1}).status_code
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(save,[1,2])),[200,409])
    def test_full_snapshot(self):
        self.write("paper","restorable")
        archive=Path(self.temp.name)/"backup.zip"
        create(self.directory,archive)
        other=Path(self.temp.name)/"restored"
        restore(archive,other)
        with closing(sqlite3.connect(other/"workspace.sqlite3")) as conn:
            self.assertEqual(conn.execute("SELECT value FROM records").fetchone()[0],'"restorable"')
        with self.assertRaises(ValueError):
            restore(archive,other)
