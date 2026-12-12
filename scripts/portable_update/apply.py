"""Install the adjacent, allowlisted portable patch and keep originals for recovery."""
import ctypes
import hashlib
import json
import os
from pathlib import Path
import tempfile

PATCH = Path(__file__).resolve().parent
PORTABLE = PATCH.parent
APP = PORTABLE / "app"
ALLOWED = {
    "apps/portable/serve.py", "services/intelligence/__init__.py",
    "services/intelligence/portable_model.py", "web/index.html", "web/core/desktop.js",
    "web/modules/system/index.js", "web/sw.js", "web/modules/intelligence/index.js",
    "web/modules/intelligence/chat.js", "web/modules/intelligence/chat.css", "web/assets/icons.svg",
}


def save_atomically(destination, content):
    with tempfile.NamedTemporaryFile(dir=destination.parent, delete=False) as file:
        staging = Path(file.name)
        file.write(content)
    try:
        staging.replace(destination)
    finally:
        staging.unlink(missing_ok=True)


def apply():
    if not (PORTABLE / "AERIUM.exe").is_file() or not (APP / "apps/portable/serve.py").is_file():
        raise ValueError("Move the AERIUM_CHAT_REPAIR folder next to AERIUM.exe and run the update again.")
    if (PATCH / "installed.txt").exists():
        print("The update is already installed. Open AERIUM.exe.")
        return
    dll = ctypes.WinDLL("kernel32", use_last_error=True)
    create = dll.CreateMutexW
    create.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_wchar_p]
    create.restype = ctypes.c_void_p
    close = dll.CloseHandle
    close.argtypes = [ctypes.c_void_p]
    key = hashlib.sha256(str(PORTABLE).lower().encode()).hexdigest()
    handle = create(None, 0, "Local\\Aerium-" + key)
    if not handle:
        raise OSError("Could not check the AERIUM launcher. Close AERIUM and try again.")
    try:
        if ctypes.get_last_error() == 183:
            raise OSError("Stop AERIUM from its launcher window, then run this update again.")
        manifest = json.loads((PATCH / "manifest.json").read_text())
        if set(manifest) != ALLOWED:
            raise ValueError("The update contains unexpected files.")
        planned = {}
        originals = {}
        backup = PATCH / "original-files"
        for name, digest in manifest.items():
            dest = APP / name
            planned[dest] = (PATCH / "files" / name).read_bytes()
            if hashlib.sha256(planned[dest]).hexdigest() != digest:
                raise ValueError(f"Update file failed verification: {name}")
            originals[dest] = dest.read_bytes() if dest.exists() else None
        for dest, old in originals.items():
            if old is not None:
                saved = backup / dest.relative_to(APP)
                saved.parent.mkdir(parents=True, exist_ok=True)
                if not saved.exists():
                    saved.write_bytes(old)
        changed = []
        try:
            for dest, content in planned.items():
                save_atomically(dest,content)
                changed.append(dest)
            (PATCH / "installed.txt").write_text("1.4.2",encoding="ascii")
        except OSError:
            for dest in reversed(changed):
                old = originals[dest]
                if old is None:
                    dest.unlink()
                else:
                    save_atomically(dest, old)
            raise
        print("Repair applied. Open AERIUM.exe and use the new browser tab it opens.")
    finally:
        close(handle)


if __name__ == "__main__":
    try:
        apply()
    except (OSError,ValueError) as error:
        print(f"Update failed: {error}")
        raise SystemExit(1)
