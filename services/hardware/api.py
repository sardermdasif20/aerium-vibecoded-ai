from __future__ import annotations

import hashlib
import hmac
import json
import math
import os
import secrets
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, Header, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator

from .catalog import BOARDS, COMPONENTS, METRICS

router = APIRouter(prefix="/api/hardware", tags=["Hardware"])
PROGRAM_ROOT = Path(__file__).resolve().parents[2]
SCHEMA = """
CREATE TABLE IF NOT EXISTS device (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, board TEXT NOT NULL, room TEXT NOT NULL,
 mode TEXT NOT NULL, secret TEXT, last_seen REAL, locked INTEGER NOT NULL DEFAULT 0,
 indicator_until REAL NOT NULL DEFAULT 0, firmware TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS sample (
 id INTEGER PRIMARY KEY, device TEXT NOT NULL REFERENCES device(id) ON DELETE CASCADE,
 t REAL NOT NULL, frame TEXT NOT NULL, values_json TEXT NOT NULL, UNIQUE(device,frame));
CREATE INDEX IF NOT EXISTS sample_device ON sample(device,id);
CREATE TABLE IF NOT EXISTS command (
 id INTEGER PRIMARY KEY, device TEXT NOT NULL REFERENCES device(id) ON DELETE CASCADE,
 kind TEXT NOT NULL, ms INTEGER NOT NULL, created REAL NOT NULL, status TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS command_device ON command(device,id);
CREATE TABLE IF NOT EXISTS event (
 id INTEGER PRIMARY KEY, device TEXT NOT NULL REFERENCES device(id) ON DELETE CASCADE,
 t REAL NOT NULL, note TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS event_device ON event(device,id);
CREATE TABLE IF NOT EXISTS rule (
 id INTEGER PRIMARY KEY, device TEXT NOT NULL REFERENCES device(id) ON DELETE CASCADE,
 metric TEXT NOT NULL, direction TEXT NOT NULL, threshold REAL NOT NULL, label TEXT NOT NULL,
 enabled INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 0);
"""

@contextmanager
def database():
    base = Path(os.environ.get("AERIUM_DATA_DIR") or PROGRAM_ROOT / "data")
    base.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(base / "hardware.sqlite3", timeout=10)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA foreign_keys=ON")
        conn.executescript(SCHEMA)
        conn.execute("BEGIN IMMEDIATE")
        yield conn
        conn.commit()
    finally:
        conn.close()


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, allow_inf_nan=False)


class Registration(Body):
    name: str = Field(min_length=1, max_length=60)
    room: str = Field(default="Workbench", min_length=1, max_length=60)
    board: Literal["esp32-s3", "uno", "pico", "adapter"] = "esp32-s3"
    mode: Literal["physical", "simulation"]


class Move(Body):
    room: str = Field(min_length=1, max_length=60)


class Frame(Body):
    frame: str = Field(pattern=r"^[a-zA-Z0-9._:-]{1,72}$")
    firmware: str = Field(default="", max_length=60)
    readings: dict[str, Annotated[float, Field(strict=True)]] = Field(min_length=1, max_length=len(METRICS))
    ack: int | None = Field(default=None, gt=0, le=0xFFFFFFFF, strict=True)

    @field_validator("readings")
    @classmethod
    def validate_readings(cls, readings):
        for key, value in readings.items():
            if key not in METRICS:
                raise ValueError(f"Unknown metric {key}")
            _, low, high = METRICS[key]
            if not math.isfinite(value) or not low <= value <= high:
                raise ValueError(f"Outside the {key} range")
            if key in ("button", "indicator", "encoder", "output_interlock") and not value.is_integer():
                raise ValueError(f"{key} must be integral")
        return readings


class Command(Body):
    action: Literal["pulse", "stop", "unlock"]
    duration_ms: int = Field(default=250, ge=25, le=1000, strict=True)
    approved: Literal[True]

    @field_validator("approved", mode="before")
    @classmethod
    def require_approval(cls, value):
        if value is not True:
            raise ValueError("Explicit approval is required")
        return value


class SimState(Body):
    temperature: float = Field(default=22, ge=-80, le=150)
    humidity: float = Field(default=55, ge=0, le=100)
    light: float = Field(default=450, ge=0, le=250000)
    soil: float = Field(default=35, ge=0, le=100)
    power: float = Field(default=8, ge=0, le=1e6)
    analog: float = Field(default=50, ge=0, le=100)
    button: Literal[0, 1] = 0
    encoder: int = Field(default=0, ge=-2_000_000_000, le=2_000_000_000)
    joystick: float = Field(default=0, ge=-1, le=1)


class Rule(Body):
    metric: str
    direction: Literal["above", "below"]
    threshold: float
    label: str = Field(min_length=1, max_length=90)


class Enable(Body):
    enabled: bool


def device(db, uid):
    row = db.execute("SELECT * FROM device WHERE id=?", (uid,)).fetchone()
    if row is None:
        raise HTTPException(404, "Device was not found")
    return row


def log(db, uid, message):
    db.execute("INSERT INTO event(device,t,note) VALUES(?,?,?)", (uid, time.time(), message))
    db.execute("DELETE FROM event WHERE device=? AND id <= (SELECT id FROM event WHERE device=? ORDER BY id DESC LIMIT 1 OFFSET 300)", (uid, uid))


def public(row):
    seen = row["last_seen"]
    return {k: row[k] for k in ("id", "name", "board", "room", "mode", "last_seen", "firmware")} | {
        "online": seen is not None and time.time() - seen < 15,
        "locked": bool(row["locked"]),
        "indicator_control": row["mode"] == "simulation" or row["board"] != "adapter",
    }


def record(db, uid, packet, readings, stamp=None):
    if stamp is None:
        stamp = time.time()
    previous = db.execute("SELECT 1 FROM sample WHERE device=? AND frame=?", (uid, packet)).fetchone()
    if previous:
        return False
    db.execute("INSERT INTO sample(device,t,frame,values_json) VALUES(?,?,?,?)", (uid, stamp, packet, json.dumps(readings, allow_nan=False)))
    db.execute("UPDATE device SET last_seen=? WHERE id=?", (stamp, uid))
    db.execute("DELETE FROM sample WHERE device=? AND id <= (SELECT id FROM sample WHERE device=? ORDER BY id DESC LIMIT 1 OFFSET 4096)", (uid, uid))
    for rule in db.execute("SELECT * FROM rule WHERE device=? AND enabled=1", (uid,)).fetchall():
        if rule["metric"] not in readings:
            continue
        value = readings[rule["metric"]]
        active = value > rule["threshold"] if rule["direction"] == "above" else value < rule["threshold"]
        if active and not rule["active"]:
            log(db, uid, f"Rule · {rule['label']} ({rule['metric']} {value:g})")
        db.execute("UPDATE rule SET active=? WHERE id=?", (int(active), rule["id"]))
    return True


def latest_readings(db, uid):
    sample = db.execute("SELECT values_json FROM sample WHERE device=? ORDER BY id DESC LIMIT 1", (uid,)).fetchone()
    return json.loads(sample["values_json"]) if sample else {}


def simulator_output(db, uid, state, stamp):
    readings = latest_readings(db, uid)
    if readings and readings.get("indicator") != state:
        readings["indicator"] = state
        record(db, uid, secrets.token_hex(8), readings, stamp)


def expire_simulator_output(db, row, now):
    deadline = row["indicator_until"]
    if row["mode"] == "simulation" and 0 < deadline <= now:
        db.execute("UPDATE device SET indicator_until=0 WHERE id=?", (row["id"],))
        simulator_output(db, row["id"], 0, deadline)


@router.get("/catalog")
def catalog():
    return {"boards": BOARDS, "components": COMPONENTS, "metrics": METRICS}


@router.get("/devices")
def devices():
    with database() as db:
        now = time.time()
        for row in db.execute("SELECT * FROM device WHERE mode='simulation' AND indicator_until>0 AND indicator_until<=?", (now,)).fetchall():
            expire_simulator_output(db, row, now)
        return [public(r) for r in db.execute("SELECT * FROM device ORDER BY name,id")]


@router.post("/devices", status_code=201)
def register(body: Registration):
    uid, token = secrets.token_hex(8), secrets.token_urlsafe(32) if body.mode == "physical" else None
    digest = hashlib.sha256(token.encode()).hexdigest() if token else None
    with database() as db:
        db.execute("INSERT INTO device(id,name,board,room,mode,secret) VALUES(?,?,?,?,?,?)", (uid, body.name, body.board, body.room, body.mode, digest))
        log(db, uid, "Registered " + body.mode + " device")
        return {"device": public(device(db, uid)), "token": token}


@router.patch("/devices/{uid}")
def move(uid: str, body: Move):
    with database() as db:
        device(db, uid)
        db.execute("UPDATE device SET room=? WHERE id=?", (body.room, uid))
        log(db, uid, f"Moved to {body.room}")
        return public(device(db, uid))


@router.delete("/devices/{uid}")
def unregister(uid: str):
    with database() as db:
        device(db, uid)
        db.execute("DELETE FROM device WHERE id=?", (uid,))
        return {"removed": True}


@router.get("/devices/{uid}/history")
def history(uid: str, limit: Annotated[int, Query(ge=1, le=4096)] = 100, after: Annotated[int, Query(ge=0)] = 0):
    with database() as db:
        expire_simulator_output(db, device(db, uid), time.time())
        rows = db.execute("SELECT id,t,values_json FROM sample WHERE device=? AND id>? ORDER BY id DESC LIMIT ?", (uid, after, limit)).fetchall()
        return [{"id": r["id"], "t": r["t"], "readings": json.loads(r["values_json"])} for r in reversed(rows)]


@router.get("/devices/{uid}/logs")
def logs(uid: str):
    with database() as db:
        expire_simulator_output(db, device(db, uid), time.time())
        return [dict(r) for r in db.execute("SELECT id,t,note FROM event WHERE device=? ORDER BY id DESC LIMIT 100", (uid,))]


@router.post("/devices/{uid}/simulate")
def simulate(uid: str, body: SimState):
    with database() as db:
        d = device(db, uid)
        if d["mode"] != "simulation":
            raise HTTPException(409, "Synthetic inputs require a simulation device")
        now = time.time()
        expire_simulator_output(db, d, now)
        readings = body.model_dump() | {"indicator": int(d["indicator_until"] > now and not d["locked"])}
        record(db, uid, secrets.token_hex(8), readings, now)
        return {"readings": readings, "mode": "simulation"}


@router.post("/devices/{uid}/commands")
def command(uid: str, body: Command):
    with database() as db:
        now = time.time()
        d = device(db, uid)
        state = public(d)
        if not state["indicator_control"]:
            raise HTTPException(409, "The protocol adapter profile is telemetry-only")
        expire_simulator_output(db, d, now)
        simulated = d["mode"] == "simulation"
        if body.action == "pulse":
            if d["locked"]:
                raise HTTPException(409, "Output is stopped. Resume it explicitly before testing.")
            if not state["online"]:
                raise HTTPException(409, "A fresh device frame is required")
            if not simulated:
                readings = latest_readings(db, uid)
                if "indicator" not in readings:
                    raise HTTPException(409, "The device has not reported an indicator channel")
                if readings.get("output_interlock"):
                    raise HTTPException(409, "The firmware's local output interlock is active")
            last = db.execute("SELECT max(created) FROM command WHERE device=? AND kind='pulse'", (uid,)).fetchone()[0]
            if last and now - last < 2:
                raise HTTPException(429, "Wait two seconds between indicator tests")
        if body.action == "stop":
            db.execute("UPDATE device SET locked=1,indicator_until=0 WHERE id=?", (uid,))
            if simulated:
                simulator_output(db, uid, 0, now)
        elif body.action == "unlock":
            db.execute("UPDATE device SET locked=0 WHERE id=?", (uid,))
        elif simulated:
            db.execute("UPDATE device SET indicator_until=? WHERE id=?", (now + body.duration_ms/1000, uid))
            simulator_output(db, uid, 1, now)
        db.execute("UPDATE command SET status='superseded' WHERE device=? AND status='queued'", (uid,))
        status = "applied to simulator" if simulated else ("gateway updated" if body.action == "unlock" else "queued")
        cmd_id = db.execute("INSERT INTO command(device,kind,ms,created,status) VALUES(?,?,?,?,?)", (uid, body.action, body.duration_ms, now, status)).lastrowid
        db.execute("DELETE FROM command WHERE device=? AND id <= (SELECT id FROM command WHERE device=? ORDER BY id DESC LIMIT 1 OFFSET 300)", (uid, uid))
        log(db, uid, f"{body.action} · {status}")
        return {"id": cmd_id, "status": status, "locked": bool(device(db, uid)["locked"])}


@router.post("/link/{uid}/exchange")
def exchange(uid: str, body: Frame, authorization: Annotated[str, Header()] = ""):
    with database() as db:
        row = db.execute("SELECT * FROM device WHERE id=? AND mode='physical'", (uid,)).fetchone()
        candidate = hashlib.sha256(authorization.removeprefix("Bearer ").encode()).hexdigest()
        if not authorization.startswith("Bearer ") or row is None or not hmac.compare_digest(row["secret"], candidate):
            raise HTTPException(401, "Device credentials rejected")
        fresh = record(db, uid, body.frame, body.readings)
        if fresh and row["firmware"] != body.firmware:
            db.execute("UPDATE device SET firmware=? WHERE id=?", (body.firmware, uid))
        if body.ack and db.execute("UPDATE command SET status='acknowledged' WHERE id=? AND device=? AND status='dispatched'", (body.ack, uid)).rowcount:
            log(db, uid, f"Device acknowledged command {body.ack}")
        expired = db.execute("UPDATE command SET status='expired' WHERE device=? AND kind='pulse' AND status='queued' AND created<?", (uid, time.time() - 3)).rowcount
        if expired:
            log(db, uid, "Indicator test expired before dispatch")
        pending = db.execute("SELECT * FROM command WHERE device=? AND status='queued' ORDER BY id DESC LIMIT 1", (uid,)).fetchone() if fresh else None
        payload = None
        if pending and (pending["kind"] == "stop" or not row["locked"]):
            db.execute("UPDATE command SET status='dispatched' WHERE id=?", (pending["id"],))
            log(db, uid, f"Dispatched command {pending['id']} to device")
            payload = {"id": pending["id"], "action": pending["kind"], "duration_ms": pending["ms"]}
        return {"accepted": fresh, "stop": bool(row["locked"]), "command": payload}


@router.get("/devices/{uid}/rules")
def rules(uid: str):
    with database() as db:
        device(db, uid)
        return [dict(r) for r in db.execute("SELECT * FROM rule WHERE device=? ORDER BY id", (uid,))]


@router.post("/devices/{uid}/rules", status_code=201)
def add_rule(uid: str, body: Rule):
    if body.metric not in METRICS or not METRICS[body.metric][1] <= body.threshold <= METRICS[body.metric][2]:
        raise HTTPException(422, "Choose a known metric and an in-range threshold")
    with database() as db:
        device(db, uid)
        if db.execute("SELECT count(*) FROM rule WHERE device=?", (uid,)).fetchone()[0] >= 100:
            raise HTTPException(409, "Device already has 100 rules")
        rid = db.execute("INSERT INTO rule(device,metric,direction,threshold,label,enabled) VALUES(?,?,?,?,?,1)", (uid, body.metric, body.direction, body.threshold, body.label)).lastrowid
        return {"id": rid}


@router.patch("/devices/{uid}/rules/{rid}")
def toggle_rule(uid: str, rid: int, body: Enable):
    with database() as db:
        if not db.execute("UPDATE rule SET enabled=?,active=0 WHERE device=? AND id=?", (body.enabled, uid, rid)).rowcount:
            raise HTTPException(404, "Rule was not found")
        return {"enabled": body.enabled}


@router.delete("/devices/{uid}/rules/{rid}")
def delete_rule(uid: str, rid: int):
    with database() as db:
        if not db.execute("DELETE FROM rule WHERE device=? AND id=?", (uid, rid)).rowcount:
            raise HTTPException(404, "Rule was not found")
        return {"removed": True}


@router.get("/firmware/{board}")
def firmware_source(board: Literal["esp32-s3", "uno", "pico"]):
    files = {"esp32-s3": "esp32-s3/src/main.cpp", "uno": "arduino/AeriumProbe/AeriumProbe.ino", "pico": "pico/main.py"}
    source = PROGRAM_ROOT / "firmware" / files[board]
    return {"filename": source.name, "source": source.read_text(encoding="utf-8")}
