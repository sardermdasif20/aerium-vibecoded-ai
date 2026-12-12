"""Portable, private backup of the complete data directory with SQLite snapshots."""
import argparse
import hashlib
import json
import os
import shutil
import sqlite3
import tempfile
import zipfile
from pathlib import Path, PurePosixPath

ROOT=Path(__file__).resolve().parents[1]
WINDOWS_RESERVED = {"CON", "PRN", "AUX", "NUL", *(f"COM{i}" for i in range(1,10)), *(f"LPT{i}" for i in range(1,10))}


def safe_name(name):
    if not isinstance(name,str) or not name or any(ord(char)<32 or char in '\\:<>"|?*' for char in name):
        return False
    p=PurePosixPath(name)
    return (not p.is_absolute() and ".." not in p.parts and name==p.as_posix()
            and all(part not in {".",".."} and not part.endswith((" ","."))
                    and part.split(".",1)[0].upper() not in WINDOWS_RESERVED for part in p.parts))



def create(src,archive):
    if not src.is_dir():
        raise ValueError("Data directory does not exist")
    if archive.exists() or src==archive or src in archive.parents:
        raise ValueError("Choose a new backup path outside the data directory")
    with tempfile.TemporaryDirectory() as work:
        staging=Path(work)
        sums={}
        for path in sorted(src.rglob("*")):
            if path.is_symlink():
                raise ValueError("Data contains a symlink")
            if not path.is_file() or path.name.endswith(("-wal","-shm","-journal")):
                continue
            name=path.relative_to(src).as_posix()
            if not safe_name(name):
                raise ValueError("Data contains a nonportable name")
            dest=staging/"files"/name
            dest.parent.mkdir(parents=True,exist_ok=True)
            with path.open("rb") as f:
                is_db=f.read(16)==b"SQLite format 3\x00"
            if is_db:
                old=sqlite3.connect(path.as_uri()+"?mode=ro",uri=True)
                new=sqlite3.connect(dest)
                try:
                    old.backup(new)
                finally:
                    old.close()
                    new.close()
            else:
                shutil.copyfile(path,dest)
            with dest.open("rb") as f:
                sums[name]=hashlib.file_digest(f,"sha256").hexdigest()
        if len({n.casefold() for n in sums})!=len(sums):
            raise ValueError("Data contains file names that collide on some systems")
        with zipfile.ZipFile(archive,"x",zipfile.ZIP_DEFLATED) as z:
            z.writestr("manifest.json",json.dumps({"format":"aerium.full.v1","sha256":sums}))
            for name in sums:
                z.write(staging/"files"/name,"files/"+name)
    return len(sums)


def restore(archive,target):
    if target.exists():
        raise ValueError("Restore requires a new destination directory to protect existing data")
    target.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as temp, zipfile.ZipFile(archive) as z:
        staging=Path(temp)/"restored"
        staging.mkdir()
        entries=z.infolist()
        if len(entries)>50000 or sum(i.file_size for i in entries)>8*1024**3:
            raise ValueError("Archive exceeds recovery limits")
        manifest=json.loads(z.read("manifest.json"))
        if manifest["format"]!="aerium.full.v1":
            raise ValueError("Unsupported backup")
        sums=manifest["sha256"]
        if not isinstance(sums,dict) or len({n.casefold() for n in sums})!=len(sums):
            raise ValueError("Invalid manifest or incompatible file names")
        if set(z.namelist())!={"manifest.json",*("files/"+n for n in sums)} or len(entries)!=len(sums)+1:
            raise ValueError("Invalid archive inventory")
        for name,digest in sums.items():
            if not safe_name(name):
                raise ValueError("Unsafe path in backup")
            out=staging/name
            out.parent.mkdir(parents=True,exist_ok=True)
            with z.open("files/"+name) as inp,out.open("xb") as dest:
                shutil.copyfileobj(inp,dest)
            with out.open("rb") as f:
                if hashlib.file_digest(f,"sha256").hexdigest()!=digest:
                    raise ValueError("Integrity check failed")
        staging.rename(target)
    return len(sums)


if __name__=="__main__":
    from dotenv import load_dotenv
    load_dotenv(ROOT/".env")
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("action",choices=("create","restore"))
    cli.add_argument("archive",type=Path)
    cli.add_argument("--data",type=Path,default=Path(os.environ.get("AERIUM_DATA_DIR") or ROOT/"data"))
    args=cli.parse_args()
    try:
        count=create(args.data.resolve(),args.archive.resolve()) if args.action=="create" else restore(args.archive.resolve(),args.data.resolve())
    except (ValueError,OSError,zipfile.BadZipFile,KeyError,sqlite3.Error) as exc:
        cli.exit(1,f"Backup operation failed: {exc}\n")
    print(f"{args.action}: {count} files verified or recorded")
