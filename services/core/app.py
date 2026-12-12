"""Single-owner desktop host. Browser writes require a same-origin custom header."""
import os
import platform
import re
import shutil
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from urllib.parse import urlsplit

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import store
from .store import ROOT
from services.intelligence import router as intelligence
from services.hardware import router as hardware
from services.professional import router as professional

started=time.monotonic()


@asynccontextmanager
async def lifespan(app):
    store.initialize()
    yield


app = FastAPI(title="AERIUM workspace API",version="1.0",lifespan=lifespan,docs_url=None,redoc_url=None)
app.include_router(store.router)
app.include_router(intelligence)
app.include_router(professional)
app.include_router(hardware)
# Additional native studio routers are registered below when present.
for name in ("creative","life"):
    if (ROOT / "services" / name / "__init__.py").exists():
        from importlib import import_module
        app.include_router(import_module("services."+name).router)

safety_hosts = ["localhost","127.0.0.1","[::1]"]
safety_hosts.extend(x.strip() for x in os.environ.get("AERIUM_TRUSTED_HOSTS","").split(",") if x.strip() and "*" not in x)
preview_origin=os.environ.get("AERIUM_EXTERNAL_ORIGIN","").rstrip("/")
parts=urlsplit(preview_origin)
if preview_origin and (parts.scheme!="https" or not parts.hostname or parts.username or parts.password or parts.path or parts.query or parts.fragment):
    raise ValueError("AERIUM_EXTERNAL_ORIGIN must be the exact private HTTPS origin")
if preview_origin:
    safety_hosts.append(parts.hostname)
rates = defaultdict(deque)


@app.middleware("http")
async def controls(request:Request, call_next):
    path=request.url.path
    device=bool(re.fullmatch(r"/api/hardware/link/[\w-]+/exchange",path))
    if path.startswith("/api/"):
        origin=request.headers.get("origin")
        allowed_origin=f"{request.url.scheme}://{request.headers.get('host','')}"
        if origin and origin not in {allowed_origin, preview_origin}:
            return JSONResponse({"detail":"Origin denied"},403)
        if request.method not in {"GET","HEAD","OPTIONS"} and not device:
            if request.headers.get("x-aerium-request") != "workspace":
                return JSONResponse({"detail":"Workspace request header required"},403)
        if request.method not in {"GET","HEAD"}:
            group=(request.client.host if request.client else "local",device)
            times=rates[group]
            now=time.monotonic()
            while times and times[0]<now-60:
                times.popleft()
            if len(times)>=900:
                return JSONResponse({"detail":"Request limit reached"},429,headers={"Retry-After":"60"})
            times.append(now)
    response=await call_next(request)
    response.headers["X-Content-Type-Options"]="nosniff"
    response.headers["Referrer-Policy"]="no-referrer"
    response.headers["X-Frame-Options"]="SAMEORIGIN"
    if path.startswith("/api/"):
        response.headers["Cache-Control"]="no-store"
    elif path=="/" or path.endswith((".html",".js",".css",".json",".webmanifest")):
        response.headers["Cache-Control"]="no-cache"
    if path=="/" or path.endswith("index.html"):
        response.headers["Content-Security-Policy"]=("default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; "
            "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; "
            "font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; "
            "frame-src 'self' blob: data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'")
    return response


app.add_middleware(TrustedHostMiddleware, allowed_hosts=safety_hosts)


class BodyLimit:
    def __init__(self,app):
        self.app=app
    async def __call__(self,scope,receive,send):
        if scope["type"]!="http":
            return await self.app(scope,receive,send)
        headers=dict(scope["headers"])
        limit=80*1024*1024
        try:
            length=int(headers.get(b"content-length",b"0"))
        except ValueError:
            length=limit+1
        if length>limit or (scope["method"] in {"POST","PUT","PATCH"} and b"content-length" not in headers):
            return await JSONResponse({"detail":"A fixed request size of at most 80 MiB is required"},413)(scope,receive,send)
        await self.app(scope,receive,send)


app.add_middleware(BodyLimit)


@app.get("/api/health")
def health():
    return {"status":"ready","version":"1.0","storage":"sqlite","mode":"local workspace"}


@app.get("/api/resources")
def resources():
    with store.db() as con:
        count=con.execute("SELECT count(*) FROM records").fetchone()[0]
    disk=shutil.disk_usage(store.data_dir())
    return {"uptime_seconds":round(time.monotonic()-started,1),"process_cpu_seconds":round(time.process_time(),3),
            "cpu_count":os.cpu_count(),"platform":platform.system(),"python":platform.python_version(),
            "storage_bytes":sum(p.stat().st_size for p in store.data_dir().glob("workspace.sqlite3*") if p.is_file()),
            "disk_free_bytes":disk.free,"records":count}


app.mount("/",StaticFiles(directory=ROOT/"web",html=True),name="web")
