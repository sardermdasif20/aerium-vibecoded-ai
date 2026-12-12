"""Verify portable startup, port selection, inference and shutdown from one parent process."""
import argparse
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time

import httpx

ROOT=Path(__file__).resolve().parents[1]


def run(engine, weights):
    with tempfile.TemporaryDirectory() as temp, socket.socket() as occupied:
        try:
            occupied.bind(("127.0.0.1",3000))
            occupied.listen(1)
        except OSError:
            pass  # An existing listener also exercises the fallback.
        env={**os.environ,"PYTHONPATH":str(ROOT),"AERIUM_PORTABLE_DIR":temp,"AERIUM_DATA_DIR":str(Path(temp)/"data"),
             "AERIUM_BUNDLED_ENGINE":str(engine),"AERIUM_BUNDLED_WEIGHTS":str(weights)}
        with open(Path(temp)/"launcher.log","w+") as log:
            process=subprocess.Popen([sys.executable,str(ROOT/"apps/portable/serve.py")],env=env,
                                     stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=log,text=True)
            try:
                raw=process.stdout.readline().strip()
                if not raw:
                    log.seek(0)
                    raise RuntimeError(log.read())
                port=int(raw)
                assert port!=3000
                root=f"http://127.0.0.1:{port}"
                with httpx.Client(timeout=10,trust_env=False) as client:
                    for _ in range(50):
                        try:
                            if client.get(root+"/api/health").is_success:
                                break
                        except httpx.ConnectError:
                            time.sleep(.1)
                    assert client.get(root).is_success
                    providers=client.get(root+"/api/intelligence/providers").raise_for_status().json()
                    assert providers["preferred"]=="llamacpp"
                    models=client.get(root+"/api/intelligence/providers/llamacpp/models").raise_for_status().json()
                    assert [m["id"] for m in models["models"]]==["aerium-local"]
                    message={"model":"aerium-local","provider":"llamacpp","messages":[{"role":"user","content":"Say hello in one short line."}],"max_tokens":24}
                    answer=client.post(root+"/api/intelligence/chat",json=message,headers={"X-Aerium-Request":"workspace"}).raise_for_status()
                    parts=[json.loads(line) for line in answer.text.splitlines()]
                    assert parts[-1]["type"]=="done" and any(p["type"]=="text" and p["text"].strip() for p in parts),parts
                assert (Path(temp)/"data"/"workspace.sqlite3").exists()
            finally:
                process.stdin.close()
                if process.wait(timeout=10):
                    log.seek(0)
                    raise RuntimeError(log.read())
            with socket.socket() as probe:
                assert probe.connect_ex(("127.0.0.1",port))!=0
            print("PASS private port fallback, bundled-model HTTP streaming, SQLite state and launcher-close shutdown")


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("engine",type=lambda s:Path(s).resolve())
    cli.add_argument("weights",type=lambda s:Path(s).resolve())
    args=cli.parse_args()
    run(args.engine,args.weights)
