"""Transactional, versioned JSON documents for the local desktop."""
import json
import os
import re
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field

ROOT = Path(__file__).resolve().parents[2]
LIMIT = 6 * 1024 * 1024
router = APIRouter(prefix="/api")
AUTO = {"shell", "notifications"}
NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.:@ -]{0,127}\Z")


def data_dir():
    return Path(os.environ.get("AERIUM_DATA_DIR") or ROOT / "data").resolve()


@contextmanager
def db():
    con = sqlite3.connect(data_dir() / "workspace.sqlite3", timeout=12)
    con.row_factory = sqlite3.Row
    try:
        with con:
            yield con
    finally:
        con.close()


def initialize():
    data_dir().mkdir(parents=True, exist_ok=True)
    with db() as con:
        con.executescript(Path(__file__).with_name("schema.sql").read_text())


def ident(value):
    if not NAME.fullmatch(value):
        raise HTTPException(422, "Invalid workspace identifier")
    return value


def encode(value):
    try:
        result = json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    except (ValueError, RecursionError):
        raise HTTPException(422, "Invalid JSON value")
    if len(result.encode()) > LIMIT:
        raise HTTPException(413, "Workspace record exceeds 6 MiB")
    return result


def decode(row):
    entry = dict(row)
    if "value" in entry:
        entry["value"] = json.loads(entry["value"])
    return entry


def save(con, namespace, key, value, expected=None):
    namespace, key = ident(namespace), ident(key)
    old = con.execute("SELECT * FROM records WHERE namespace=? AND key=?", (namespace,key)).fetchone()
    rev = old["revision"] if old else 0
    if expected is not None and expected != rev:
        raise HTTPException(409, "This record was edited elsewhere. Reload before saving.")
    if old and old["value"] == value:
        return {"revision": rev, "updated_at": old["updated_at"]}
    now = datetime.now(timezone.utc).isoformat(timespec="milliseconds")
    vals = (namespace, key, value, rev+1, now)
    con.execute("INSERT OR REPLACE INTO records VALUES (?,?,?,?,?)", vals)
    if namespace not in AUTO:
        con.execute("INSERT INTO history(namespace,key,value,revision,updated_at) VALUES (?,?,?,?,?)", vals)
        con.execute("""DELETE FROM history WHERE namespace=? AND key=? AND id NOT IN
                    (SELECT id FROM history WHERE namespace=? AND key=? ORDER BY id DESC LIMIT 20)""",
                    (namespace,key,namespace,key))
    return {"revision": rev+1,"updated_at":now}


class Record(BaseModel):
    value: Any
    expected_revision: int | None = Field(default=None, ge=0)


@router.get("/store/{namespace}")
def list_records(namespace: str):
    with db() as con:
        return {"items": [decode(r) for r in con.execute("SELECT * FROM records WHERE namespace=? ORDER BY updated_at DESC,key", (ident(namespace),))]}


@router.get("/store/{namespace}/{key}")
def read(namespace: str, key: str):
    with db() as con:
        row = con.execute("SELECT * FROM records WHERE namespace=? AND key=?",(ident(namespace), ident(key))).fetchone()
        if not row:
            raise HTTPException(404, "Record not found")
        return decode(row)


@router.put("/store/{namespace}/{key}")
def put(namespace: str, key: str, record: Record):
    value = encode(record.value)
    with db() as con:
        con.execute("BEGIN IMMEDIATE")
        return save(con,namespace,key,value,record.expected_revision)


@router.delete("/store/{namespace}/{key}")
def delete(namespace: str, key: str):
    with db() as con:
        args=(ident(namespace),ident(key))
        con.execute("DELETE FROM records WHERE namespace=? AND key=?",args)
        con.execute("DELETE FROM history WHERE namespace=? AND key=?",args)
    return Response(status_code=204)


@router.get("/history")
def history():
    with db() as con:
        return {"items":[dict(r) for r in con.execute("SELECT id,namespace,key,revision,updated_at FROM history ORDER BY id DESC LIMIT 500")]}


@router.get("/history/{version}")
def version(version:int):
    with db() as con:
        row=con.execute("SELECT * FROM history WHERE id=?",(version,)).fetchone()
        if not row:
            raise HTTPException(404, "Version unavailable")
        return decode(row)


@router.post("/history/{version}/restore")
def restore(version:int):
    with db() as con:
        con.execute("BEGIN IMMEDIATE")
        row=con.execute("SELECT * FROM history WHERE id=?",(version,)).fetchone()
        if not row:
            raise HTTPException(404,"Version unavailable")
        return save(con,row["namespace"],row["key"],row["value"])


@router.get("/inventory")
def inventory():
    with db() as con:
        return {"items":[dict(r) for r in con.execute("""SELECT namespace,key,revision,updated_at,
            length(CAST(value AS BLOB)) AS bytes FROM records ORDER BY updated_at DESC""")]}


class Imported(BaseModel):
    model_config = ConfigDict(extra="forbid")
    namespace:str
    key:str
    value:Any


class Backup(BaseModel):
    format:str
    records:list[Imported] = Field(max_length=10000)


@router.get("/backup")
def backup():
    with db() as con:
        return {"format":"aerium.workspace.v1","records":[decode(r) for r in con.execute(
            "SELECT namespace,key,value FROM records ORDER BY namespace,key")]}


@router.post("/backup")
def import_backup(body:Backup):
    if body.format != "aerium.workspace.v1":
        raise HTTPException(422,"Unsupported backup format")
    seen=set()
    with db() as con:
        con.execute("BEGIN IMMEDIATE")
        for r in body.records:
            pair=(r.namespace,r.key)
            if pair in seen:
                raise HTTPException(422,"Duplicate backup key")
            seen.add(pair)
            save(con,*pair,encode(r.value))
    return {"imported":len(seen)}
