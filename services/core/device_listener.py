"""Dedicated optional TLS listener for authenticated board exchanges only."""
import argparse
import os
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
import uvicorn

from services.hardware.api import exchange

app=FastAPI(docs_url=None,redoc_url=None,openapi_url=None)
app.add_api_route("/api/hardware/link/{uid}/exchange",exchange,methods=["POST"])


@app.middleware("http")
async def restrict_frames(request:Request,call_next):
    if request.method=="POST":
        try:
            length=int(request.headers.get("content-length","-1"))
        except ValueError:
            length=-1
        if not 0<length<=16384:
            return JSONResponse({"detail":"Expected a frame up to 16 KiB"},413)
        if request.headers.get("origin") or not request.headers.get("authorization","").startswith("Bearer "):
            return JSONResponse({"detail":"Device authorization required"},401)
    return await call_next(request)


if __name__=="__main__":
    root=Path(__file__).resolve().parents[2]
    load_dotenv(root/".env")
    os.environ.setdefault("AERIUM_DATA_DIR",str(root/"data"))
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cert",required=True,type=Path)
    parser.add_argument("--key",required=True,type=Path)
    parser.add_argument("--host",required=True,help="Local interface or IP address to listen on")
    parser.add_argument("--port",default=3443,type=int)
    args=parser.parse_args()
    uvicorn.run(app,host=args.host,port=args.port,ssl_keyfile=str(args.key),ssl_certfile=str(args.cert),
                access_log=False,proxy_headers=False,limit_concurrency=20)
