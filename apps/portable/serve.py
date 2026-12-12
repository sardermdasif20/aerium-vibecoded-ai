"""Private service supervisor for the Windows portable launcher."""
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import threading
import time

from dotenv import load_dotenv
import httpx
import uvicorn

from services.intelligence import portable_model

APP = Path(__file__).resolve().parents[2]


def available_port(preferred=0):
    """Allocate a loopback socket. Keep it open until the caller can use it."""
    sock = socket.socket()
    if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
    try:
        try:
            sock.bind(("127.0.0.1", preferred))
        except OSError:
            if not preferred:
                raise
            sock.bind(("127.0.0.1", 0))
        sock.listen(128)
        return sock
    except BaseException:
        sock.close()
        raise


def model_server(portable, stopped, *, use_quality=True):
    executable = Path(os.environ.get("AERIUM_BUNDLED_ENGINE") or portable / "ai" / "llama-server.exe")
    custom = os.environ.get("AERIUM_BUNDLED_WEIGHTS")
    quality = use_quality and not custom and portable_model.model_installed()
    weights = portable_model.target() if quality else Path(custom or portable / "ai" / "aerium-local.gguf")
    if not executable.is_file() or not weights.is_file():
        return None
    with available_port() as reserve:
        port = reserve.getsockname()[1]
    key = secrets.token_urlsafe(32)
    command = [str(executable), "--model", str(weights), "--host", "127.0.0.1", "--port", str(port),
               "--alias", "aerium-local", "--ctx-size", ("8192" if quality else "4096"), "--parallel", "1",
               "--threads", str(min(4, os.cpu_count() or 1)), "--n-gpu-layers", "0", "--no-ui", "--api-key", key]
    try:
        process = subprocess.Popen(command, cwd=executable.parent, stdin=subprocess.DEVNULL,
                                   stdout=sys.stderr, stderr=sys.stderr, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except OSError as error:
        print(f"Bundled AI could not start: {error}", file=sys.stderr, flush=True)
        return None
    ready = False
    deadline = time.monotonic() + 25
    try:
        with httpx.Client(timeout=.4, trust_env=False, headers={"Authorization": f"Bearer {key}"}) as client:
            while not stopped.is_set() and process.poll() is None and time.monotonic() < deadline:
                try:
                    if client.get(f"http://127.0.0.1:{port}/health").is_success:
                        os.environ["LLAMACPP_BASE_URL"] = f"http://127.0.0.1:{port}/v1"
                        os.environ["LLAMACPP_API_KEY"] = key
                        os.environ["LLAMACPP_MODEL"] = "aerium-local"
                        os.environ["AERIUM_PREFERRED_PROVIDER"] = "llamacpp"
                        os.environ["AERIUM_ACTIVE_MODEL_TIER"] = "quality" if quality else "starter"
                        ready = True
                        return process
                except httpx.HTTPError:
                    pass
                stopped.wait(.2)
        print("Bundled AI did not reach readiness. The workspace can still start.", file=sys.stderr, flush=True)
        return None
    finally:
        if not ready:
            stop_process(process)
    if quality and not stopped.is_set():
        os.environ["AERIUM_QUALITY_LOAD_FAILED"] = "1"
        print("Falling back to the starter model.",file=sys.stderr,flush=True)
        return model_server(portable, stopped, use_quality=False)


def stop_process(process):
    if process is not None and process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=4)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()


def main():
    portable = Path(os.environ.get("AERIUM_PORTABLE_DIR") or APP.parent)
    os.chdir(APP)
    load_dotenv(portable / ".env")
    os.environ.setdefault("AERIUM_DATA_DIR", str(portable / "data"))
    os.environ["AERIUM_PORTABLE_MODEL_MANAGER"] = "1"
    stopped = threading.Event()
    server = uvicorn.Server(uvicorn.Config("services.core.app:app", host="127.0.0.1",
                                          proxy_headers=False, access_log=False, timeout_graceful_shutdown=3))
    def watch_launcher():
        try:
            os.read(0, 1)
        finally:
            stopped.set()
            server.should_exit = True
    threading.Thread(target=watch_launcher, daemon=True).start()
    model = None
    try:
        with available_port(3000) as listener:
            model = model_server(portable, stopped)
            if stopped.is_set():
                return
            # The launcher accepts only this port announcement on stdout.
            print(listener.getsockname()[1], flush=True)
            server.run(sockets=[listener])
    finally:
        stop_process(model)


if __name__ == "__main__":
    main()
