"""Cross-platform local entry point."""
import os
import sys
from pathlib import Path
from dotenv import load_dotenv
import uvicorn

ROOT=Path(__file__).resolve().parent
if __name__=="__main__":
    os.chdir(ROOT)
    load_dotenv(ROOT/".env")
    os.environ.setdefault("AERIUM_DATA_DIR",str(ROOT/"data"))
    host=os.environ.get("AERIUM_HOST","127.0.0.1")
    port=int(os.environ.get("AERIUM_PORT","3000"))
    print(f"AERIUM workspace  ·  http://{host}:{port}",flush=True)
    uvicorn.run("services.core.app:app",host=host,port=port,proxy_headers=False,access_log=False)
