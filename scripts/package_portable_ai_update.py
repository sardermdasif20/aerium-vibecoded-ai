"""Build the small patch for the already installed Windows portable app."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib
import json
import runpy
import sys

ROOT=Path(__file__).resolve().parents[1]
UPDATER=ROOT/"scripts/portable_update"


if __name__=="__main__":
    destination=Path(sys.argv[1])
    paths=runpy.run_path(str(UPDATER/"apply.py"))["ALLOWED"]
    manifest={}
    with ZipFile(destination,"w",ZIP_DEFLATED) as z:
        prefix="AERIUM_CHAT_REPAIR/"
        for name in sorted(paths):
            data=(ROOT/name).read_bytes()
            manifest[name]=hashlib.sha256(data).hexdigest()
            z.writestr(prefix+"files/"+name,data)
        z.writestr(prefix+"manifest.json",json.dumps(manifest,indent=2))
        for name in ("apply.py","APPLY_AI_UPDATE.cmd","START_HERE.txt"):
            z.write(UPDATER/name,prefix+name)
    with ZipFile(destination) as z:
        assert z.testzip() is None
        for name,expected in manifest.items():
            assert hashlib.sha256(z.read(prefix+"files/"+name)).hexdigest()==expected
    print(f"Verified {len(manifest)} patch files and ZIP integrity. {destination.stat().st_size} bytes.")
