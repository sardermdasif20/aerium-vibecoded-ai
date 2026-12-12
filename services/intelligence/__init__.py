import asyncio
import json
import os
import time

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse

from . import portable_model, research
from .providers import ChatInput, client, discover, headers, parse_line, payload, providers, select

router = APIRouter(prefix="/api/intelligence", tags=["Intelligence"])
_generation_slots = asyncio.Semaphore(8)
router.include_router(portable_model.router)


@router.get("/providers")
def configuration():
    return {"preferred": os.environ.get("AERIUM_PREFERRED_PROVIDER"), "providers": [{"id": p.id, "label": p.label, "configured": p.ready, "local": p.local,
                           "default_model": p.model, "protocol": p.protocol} for p in providers().values()]}


@router.get("/local-models")
async def local_models():
    """Probe only configured loopback inference servers. Never contact cloud providers."""
    async def probe(p):
        try:
            async with asyncio.timeout(3):
                found = await discover(p)
            return {"provider": p.id, "models": found[:100], "available": True}
        except (httpx.HTTPError, TimeoutError, ValueError, KeyError, TypeError):
            return {"provider": p.id, "models": [], "available": False}
    selected = [p for p in providers().values() if p.id in {"ollama", "llamacpp"} and p.local]
    return {"servers": await asyncio.gather(*(probe(p) for p in selected))}


@router.get("/providers/{identity}/models")
async def models(identity: str):
    p = select(identity)
    try:
        result = await discover(p)
    except httpx.HTTPStatusError as e:
        raise HTTPException(502, f"{p.label} model discovery returned HTTP {e.response.status_code}")
    except (httpx.HTTPError, ValueError, KeyError):
        raise HTTPException(502, f"Could not read the {p.label} model list. Check the server and its configuration.")
    return {"models": result, "provider": identity}


def line(kind, **fields):
    return json.dumps({"type": kind, **fields}, ensure_ascii=False) + "\n"


async def fit_portable_context(p, request, tier):
    """Fit the newest complete turns using the bundled engine's own tokenizer."""
    if request.messages[-1].media:
        raise HTTPException(422, "The bundled model reads text. Choose a vision provider for images, or attach a text document.")
    limit = 8192 if tier == "quality" else 4096
    max_tokens = min(request.max_tokens, 2048 if tier == "quality" else 1024)
    base = p.base.rstrip("/").removesuffix("/v1")
    cleaned = [m.model_copy(update={"media": None}) for m in request.messages]
    starts = [i for i, message in enumerate(cleaned) if message.role == "user"]

    async def fits(connection, start):
        candidate = request.model_copy(update={"messages": cleaned[start:], "max_tokens": max_tokens})
        _, body = payload(p, candidate)
        response = await connection.post(base+"/apply-template", json={"messages":body["messages"]}, headers=headers(p))
        response.raise_for_status()
        prompt = response.json()["prompt"]
        response = await connection.post(base+"/tokenize", json={"content":prompt}, headers=headers(p))
        response.raise_for_status()
        tokens = response.json()["tokens"]
        return candidate, len(tokens) + max_tokens + 32 <= limit

    try:
        async with asyncio.timeout(12), client(p) as connection:
            candidate, fits_all = await fits(connection, starts[0])
            if fits_all:
                return candidate, starts[0]
            smallest, fits_latest = await fits(connection, starts[-1])
            if not fits_latest:
                raise HTTPException(413, "This message exceeds the local model's context. Try a shorter prompt or remove reference material.")
            low, high = 1, len(starts)-1
            candidate = smallest
            while low < high:
                mid = (low+high)//2
                attempt, enough = await fits(connection, starts[mid])
                if enough:
                    candidate, high = attempt, mid
                else:
                    low = mid+1
            return candidate, starts[high]
    except (httpx.HTTPError, TimeoutError, ValueError, KeyError, TypeError):
        # The stream handles real connection errors, with normal provider diagnostics.
        return request.model_copy(update={"messages":cleaned,"max_tokens":max_tokens}), 0


@router.post("/chat")
async def chat(q: ChatInput, request: Request):
    p = select(q.provider)
    tier=os.environ.get("AERIUM_ACTIVE_MODEL_TIER")
    skipped=0
    if tier in {"starter","quality"} and p.id=="llamacpp" and q.model=="aerium-local":
        q,skipped=await fit_portable_context(p,q,tier)
    suffix, body = payload(p, q)
    async def stream():
        start = time.monotonic()
        usage = {}
        complete = False
        size = 0
        try:
            async with asyncio.timeout(360), _generation_slots, client(p) as connection:
                async with connection.stream("POST", p.base.rstrip("/") + suffix, json=body, headers=headers(p)) as reply:
                    reply.raise_for_status()
                    async for upstream in reply.aiter_lines():
                        if await request.is_disconnected():
                            return
                        record = parse_line(p.protocol, upstream)
                        if not record:
                            continue
                        delta, counters, ended = record
                        if delta:
                            size += len(delta)
                            if size > 200000:
                                yield line("error", message="Response exceeded the display limit")
                                return
                            yield line("text", text=delta)
                        if isinstance(counters, dict):
                            usage.update({k:v for k,v in counters.items() if isinstance(v,(int,float))})
                        complete |= ended
            if complete:
                yield line("done", model=q.model, provider=p.id, seconds=round(time.monotonic()-start, 3), usage=usage, omitted_messages=skipped)
            else:
                yield line("error", message="Provider closed the stream before confirming completion")
        except httpx.HTTPStatusError as e:
            status=e.response.status_code
            if p.id=="ollama" and status==404:
                message=f"Ollama could not find {q.model}. Run Discover and choose an installed model, or pull it in Ollama."
            elif status in {401,403}:
                message=f"{p.label} rejected authentication. Check the key and model access in your server configuration."
            elif status==429:
                message=f"{p.label} returned a rate or quota limit. Check your provider account before retrying."
            else:
                message=f"{p.label} returned HTTP {status}. Check the model, its input support, and the provider logs."
            yield line("error", message=message)
        except (ValueError, KeyError, TypeError, IndexError, AttributeError):
            yield line("error", message="The provider returned an unsupported or incomplete response")
        except httpx.ConnectError:
            message=(f"{p.label} is not reachable. Start your local model server, then reconnect."
                     if p.local else f"Could not reach {p.label}. Check the server’s network connection.")
            yield line("error", message=message)
        except (httpx.TimeoutException, TimeoutError):
            yield line("error", message=f"{p.label} took too long to reply. Try a smaller model or a shorter prompt.")
        except httpx.HTTPError:
            yield line("error", message=f"The connection to {p.label} ended before the answer finished. Check the server and retry.")
    return StreamingResponse(stream(), media_type="application/x-ndjson", headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})


router.add_api_route("/research", research.search, methods=["POST"])
router.add_api_route("/extract", research.extract, methods=["POST"])
