"""Integration check for the downloaded portable GGUF under the Python launcher."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import httpx
from services.intelligence import portable_model

ROOT=Path(__file__).resolve().parents[1]
HEADER={"X-Aerium-Request":"workspace"}


def stream(client, url, messages):
    req={"provider":"llamacpp","model":"aerium-local","temperature":0,"max_tokens":60,"messages":messages}
    result=client.post(url+"/api/intelligence/chat",json=req,headers=HEADER).raise_for_status()
    records=[json.loads(line) for line in result.text.splitlines()]
    assert records[-1]["type"]=="done",records
    return "".join(r["text"] for r in records if r["type"]=="text").strip(),records[-1]


def run(engine, weights):
    with weights.open("rb") as model:
        assert hashlib.file_digest(model,"sha256").hexdigest()==portable_model.SHA256
    with tempfile.TemporaryDirectory(dir=weights.parent) as temp:
        data=Path(temp)/"data"
        path=data/"models"
        path.mkdir(parents=True)
        os.link(weights,path/portable_model.NAME)
        env={**os.environ,"PYTHONPATH":str(ROOT),"AERIUM_DATA_DIR":str(data),
             "AERIUM_BUNDLED_ENGINE":str(engine),"AERIUM_PORTABLE_DIR":temp}
        env.pop("AERIUM_BUNDLED_WEIGHTS",None)
        log=(Path(temp)/"launcher.log").open("w+")
        proc=subprocess.Popen([sys.executable,str(ROOT/"apps/portable/serve.py")],env=env,
                              stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=log,text=True)
        try:
            url=f"http://127.0.0.1:{int(proc.stdout.readline().strip())}"
            with httpx.Client(timeout=60,trust_env=False) as client:
                for _ in range(50):
                    try:
                        if client.get(url+"/api/health").is_success:
                            break
                    except httpx.RequestError:
                        time.sleep(.15)
                status=client.get(url+"/api/intelligence/portable-model").raise_for_status().json()
                assert status["active"]=="quality" and status["installed"],status
                for prompt, expected in (("What is 19 plus 23? Reply with the number.","42"),
                                         ("Answer with the color of a ripe banana in English.","yellow")):
                    result,_=stream(client,url,[{"role":"user","content":prompt}])
                    assert expected in result.lower(),result
                    print(f"PASS {prompt} → {result}")
                older=[{"role":"user","content":"note "*10500},{"role":"assistant","content":"Understood."}]
                result,meta=stream(client,url,older+[{"role":"user","content":"What is two plus two? Answer with the number."}])
                assert ("4" in result or "four" in result.lower()) and meta["omitted_messages"]==2,(result,meta)
                print("PASS retained the latest prompt when old history exceeded the model context")
        finally:
            proc.stdin.close()
            if proc.wait(timeout=12):
                log.seek(0)
                print(log.read())
            log.close()

if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("engine",type=lambda s:Path(s).resolve())
    cli.add_argument("weights",type=lambda s:Path(s).resolve())
    args=cli.parse_args()
    run(args.engine,args.weights)
