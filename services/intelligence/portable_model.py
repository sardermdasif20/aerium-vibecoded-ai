"""Install the optional, hash-pinned model for AERIUM Portable."""
from contextlib import contextmanager
import hashlib
import os
from pathlib import Path
import shutil
import threading

import httpx
from fastapi import APIRouter, HTTPException

from services.core.store import data_dir

MODEL = "Qwen2.5 1.5B Instruct"
NAME = "qwen2.5-1.5b-instruct-q3_k_m.gguf"
SIZE = 924455968
SHA256 = "58cb5c05ecef48e82961f1a2be6544145ea26136f69dddda4bbbd092f0e4b993"
URL = f"https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/91cad51170dc346986eccefdc2dd33a9da36ead9/{NAME}?download=true"
router = APIRouter(prefix="/portable-model", tags=["Intelligence"])
lock = threading.Lock()
running = False
failure = ""


def target():
    return data_dir() / "models" / NAME


def model_installed():
    try:
        return target().stat().st_size == SIZE
    except FileNotFoundError:
        return False


def partial_path():
    return target().with_suffix(".part")


def file_size(path):
    try:
        return path.stat().st_size
    except FileNotFoundError:
        return 0


@router.get("")
def status():
    if os.environ.get("AERIUM_PORTABLE_MODEL_MANAGER") != "1":
        return {"available": False}
    installed = model_installed()
    with lock:
        downloading, error = running, failure
    active = os.environ.get("AERIUM_ACTIVE_MODEL_TIER")
    return {"available": True, "name": MODEL, "bytes": SIZE,
            "downloaded": SIZE if installed else min(SIZE, file_size(partial_path())),
            "installed": installed, "active": active, "downloading": downloading,
            "restart_required": installed and active != "quality",
            "load_failed": os.environ.get("AERIUM_QUALITY_LOAD_FAILED")=="1", "error": error}


def fetch(url, partial, expected_size, sha256, *, http=None):
    """Resume a valid partial range and publish only after verifying the full model."""
    @contextmanager
    def connection():
        if http is not None:
            yield http
        else:
            with httpx.Client(timeout=httpx.Timeout(45, connect=12), follow_redirects=True, max_redirects=6) as c:
                yield c

    offset = file_size(partial)
    if offset > expected_size:
        partial.unlink()
        offset = 0
    if offset < expected_size:
        headers = {"Accept-Encoding": "identity"}
        if offset:
            headers["Range"] = f"bytes={offset}-"
        with connection() as client:
            with client.stream("GET", url, headers=headers) as reply:
                reply.raise_for_status()
                if reply.status_code == 206:
                    if reply.headers.get("content-range") != f"bytes {offset}-{expected_size-1}/{expected_size}":
                        raise ValueError("The server returned a different file range. Try again.")
                elif reply.status_code == 200:
                    offset = 0
                else:
                    raise ValueError("The model server did not return file content.")
                with partial.open("ab" if offset else "wb") as file:
                    for part in reply.iter_bytes(256 * 1024):
                        offset += len(part)
                        if offset > expected_size:
                            raise ValueError("The download exceeded the expected model size.")
                        file.write(part)
    if offset != expected_size:
        raise ValueError("The download stopped early. Select Resume download.")
    with partial.open("rb") as file:
        valid = hashlib.file_digest(file,"sha256").hexdigest() == sha256
    if not valid:
        partial.unlink()
        raise ValueError("The model checksum did not match. Download it again.")


def job():
    global running, failure
    try:
        download = partial_path()
        fetch(URL, download, SIZE, SHA256)
        download.replace(target())
    except (OSError,ValueError,httpx.HTTPError) as error:
        with lock:
            failure = str(error) if isinstance(error,ValueError) else (
                "The download stopped. Check internet access and free disk space, then select Resume download.")
    finally:
        with lock:
            running = False


@router.post("/install", status_code=202)
def start():
    global running, failure
    if os.environ.get("AERIUM_PORTABLE_MODEL_MANAGER") != "1":
        raise HTTPException(404,"This model installer is for AERIUM Portable.")
    with lock:
        if model_installed() or running:
            return {"accepted": True}
        target().parent.mkdir(parents=True, exist_ok=True)
        if shutil.disk_usage(target().parent).free < max(0, SIZE-file_size(partial_path())) + 64*1024**2:
            raise HTTPException(507,"Free at least 1 GB of disk space, then retry.")
        running = True
        failure = ""
        threading.Thread(target=job, daemon=True, name="aerium-model-download").start()
    return {"accepted": True}
