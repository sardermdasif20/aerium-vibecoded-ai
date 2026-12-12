"""Install a release ZIP in a clean temporary directory and smoke-test its extracted app."""
import argparse
import hashlib
import os
import socket
import subprocess
import time
import urllib.request
import sys
import tempfile
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

EXCLUDED = {"node_modules", "__pycache__", ".pio", ".venv", "data", ".git", ".env"}
REQUIRED = {"README.md", ".env.example", "requirements.lock", "package-lock.json", "run.py",
            "install.cmd", "start.cmd", "services/core/schema.sql",
            "firmware/esp32-s3/src/main.cpp", "web/index.html", "tests/test_core.py"}


def smoke(project,python,temp,env):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1",0))
        port=sock.getsockname()[1]
    server_env={**env,"AERIUM_HOST":"127.0.0.1","AERIUM_PORT":str(port),"AERIUM_DATA_DIR":str(Path(temp)/"smoke-data")}
    root=f"http://127.0.0.1:{port}"
    with (Path(temp)/"startup.log").open("w") as log:
        proc=subprocess.Popen([python,"run.py"],cwd=project,env=server_env,stdout=log,stderr=log)
        try:
            for _ in range(120):
                if proc.poll() is not None:
                    raise RuntimeError("Extracted app failed to start: "+(Path(temp)/"startup.log").read_text())
                try:
                    with urllib.request.urlopen(root+"/api/health",timeout=1) as r:
                        assert r.status==200 and b'"ready"' in r.read()
                    with urllib.request.urlopen(root,timeout=1) as r:
                        assert r.status==200 and b'Aerium' in r.read()
                    return
                except OSError:
                    time.sleep(.15)
            raise TimeoutError("Extracted app never reached readiness")
        finally:
            proc.terminate()
            proc.wait(timeout=12)


def verify(archive):
    with archive.open("rb") as file:
        digest = hashlib.file_digest(file,"sha256").hexdigest()
    with tempfile.TemporaryDirectory(prefix="aerium-extracted-") as temp, ZipFile(archive) as z:
        names = z.namelist()
        if len(set(names)) != len(names) or z.testzip() is not None:
            raise ValueError("Invalid archive members or failing CRC")
        for name in names:
            parts=PurePosixPath(name).parts
            if len(parts)<2 or parts[0]!="AERIUM" or ".." in parts or "\\" in name or ":" in name or EXCLUDED.intersection(parts):
                raise ValueError("Unexpected archive member: "+name)
        if not {"AERIUM/"+path for path in REQUIRED}.issubset(names):
            raise ValueError("Release is missing required project files")
        z.extractall(temp)
        project=Path(temp)/"AERIUM"
        env={**os.environ,"AERIUM_PYTHON":sys.executable}
        if os.name=="nt":
            subprocess.run(["cmd","/c","install.cmd"],cwd=project,env=env,check=True)
            python=project/".venv"/"Scripts"/"python.exe"
        else:
            subprocess.run(["sh","install.sh"],cwd=project,env=env,check=True)
            python=project/".venv"/"bin"/"python"
        subprocess.run([python,"-m","unittest","-q","tests.test_core"],cwd=project,env=env,check=True)
        smoke(project,python,temp,env)
    print(f"Verified {len(names)} files, extracted locked install, app startup and core API")
    print(f"SHA-256 {digest}")


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("archive",type=Path)
    verify(cli.parse_args().archive.resolve())
