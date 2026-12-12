"""Package distributable source trees and bundled runtime assets. Never collect host data."""
import argparse
import hashlib
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

ROOT=Path(__file__).resolve().parents[1]
FOLDERS={"docs","scripts","services","web","firmware","tests","extensions","design",".github","infrastructure","apps"}
FILES={"README.md","LICENSE","CONTRIBUTING.md","CHANGELOG.md","ROADMAP.md","SECURITY.md","THIRD_PARTY.md","run.py","install.sh","start.sh","install.cmd","start.cmd","setup-ai.cmd","Dockerfile","docker-compose.yml",".gitignore",".dockerignore",".env.example","package.json","package-lock.json","requirements.in","requirements-dev.in","requirements.lock","requirements-dev.lock"}
SKIP={"node_modules","__pycache__",".pio",".venv",".pytest_cache",".cache",".git",".DS_Store","test-results","playwright-report",".ruff_cache"}
BLOCK={".pyc",".log",".db",".sqlite",".sqlite3",".gguf",".pem",".key",".tgz",".bin",".elf",".map"}
def package(out):
    files=[]
    for p in ROOT.iterdir():
        if p.name in FILES and p.is_file():
            files.append(p)
        if p.name in FOLDERS and p.is_dir():
            for child in p.rglob("*"):
                rel=child.relative_to(ROOT)
                if child.is_file() and not child.is_symlink() and not any(k in SKIP or k.startswith(".venv") for k in rel.parts) and child.suffix not in BLOCK and not child.name.startswith(".env") and child.name.lower() not in {"secrets.h","config.private.h"}:
                    files.append(child)
    with ZipFile(out,"w",ZIP_DEFLATED,compresslevel=7) as z:
        for p in sorted(files):
            z.write(p,"AERIUM/"+p.relative_to(ROOT).as_posix())
    with ZipFile(out) as z:
        if z.testzip() is not None:
            raise ValueError("CRC validation failed")
        print(f"Verified {len(z.namelist())} archive members")
    with out.open("rb") as f:
        print(hashlib.file_digest(f,"sha256").hexdigest(),out)
if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("zip",type=Path,nargs="?",default=ROOT.parent/"AERIUM_COMPLETE.zip")
    package(cli.parse_args().zip)
