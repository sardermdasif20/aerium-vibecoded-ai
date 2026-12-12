"""Opt-in loopback media engines. User input never selects an upstream host."""
import base64
import binascii
import json
import os
import re
import secrets
import time
from pathlib import Path
from urllib import error, parse, request as urlrequest

from fastapi import APIRouter, Body, HTTPException, Response
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/creative", tags=["creative"])
jobs: dict[str, tuple[str, float]] = {}
MAX_MEDIA = 24 * 1024 * 1024


class Prompt(BaseModel):
    prompt: str = Field(min_length=1, max_length=2000)


class Vision(Prompt):
    image: str = Field(min_length=8, max_length=2_800_000)


def engine(name: str) -> str:
    raw = os.getenv("AERIUM_" + name + "_URL", "").strip()
    if not raw:
        raise HTTPException(503, f"Configure AERIUM_{name}_URL to use this local engine.")
    try:
        p = parse.urlsplit(raw)
        allowed = p.hostname in {"127.0.0.1", "localhost", "::1"} and p.port
    except ValueError:
        allowed = False
    if not allowed or p.scheme not in {"http", "https"} or p.username or p.password or p.query or p.fragment:
        raise HTTPException(503, "Configure a loopback HTTP(S) URL with an explicit port.")
    return raw.rstrip("/")


class NoRedirect(urlrequest.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def call(name, route, payload=None, content_type="application/json", binary=False, limit=MAX_MEDIA):
    body = json.dumps(payload).encode() if isinstance(payload, dict) else payload
    req = urlrequest.Request(engine(name) + route, data=body, headers={"Content-Type": content_type})
    opener = urlrequest.build_opener(urlrequest.ProxyHandler({}), NoRedirect)
    try:
        with opener.open(req, timeout=180) as result:
            data = result.read(limit + 1)
    except (TimeoutError, error.URLError, OSError):
        raise HTTPException(502, "The configured engine did not complete the request.") from None
    if len(data) > limit:
        raise HTTPException(413, "Media engine output exceeds the size limit.")
    if binary:
        return data
    try:
        value = json.loads(data)
        if not isinstance(value, dict):
            raise ValueError
        return value
    except (ValueError, UnicodeError):
        raise HTTPException(502, "The media engine returned an unsupported response.") from None


@router.post("/image")
def image(body: Prompt):
    data = call("SD", "/sdapi/v1/txt2img", {"prompt": body.prompt, "steps": 18, "width": 512, "height": 512, "batch_size": 1})
    try:
        encoded = data["images"][0]
        png = base64.b64decode(encoded, validate=True)
        if not png.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValueError
    except (KeyError, IndexError, TypeError, ValueError, binascii.Error):
        raise HTTPException(502, "The image engine did not return a PNG.") from None
    return Response(png, media_type="image/png")


def apply_prompt(value, prompt):
    if isinstance(value, str):
        return value.replace("{{prompt}}", prompt)
    if isinstance(value, list):
        return [apply_prompt(v, prompt) for v in value]
    if isinstance(value, dict):
        return {k: apply_prompt(v, prompt) for k, v in value.items()}
    return value


@router.post("/video")
def start_video(body: Prompt):
    engine("COMFY")
    template = os.getenv("AERIUM_COMFY_VIDEO_WORKFLOW")
    if not template:
        raise HTTPException(503, "Set AERIUM_COMFY_VIDEO_WORKFLOW to a trusted ComfyUI API workflow file.")
    try:
        with Path(template).open(encoding="utf-8") as f:
            raw = f.read(1024 * 1024 + 1)
        if len(raw) > 1024 * 1024 or "{{prompt}}" not in raw:
            raise ValueError
        graph = json.loads(raw)
        if not isinstance(graph, dict) or not graph:
            raise ValueError
    except (OSError, ValueError):
        raise HTTPException(503, "The configured API workflow must contain a {{prompt}} input.") from None
    now = time.monotonic()
    for k, (_, expiry) in list(jobs.items()):
        if expiry < now:
            jobs.pop(k, None)
    if len(jobs) >= 32:
        raise HTTPException(429, "Read completed jobs before queuing more video.")
    result = call("COMFY", "/prompt", {"prompt": apply_prompt(graph, body.prompt)})
    pid = result.get("prompt_id")
    if not isinstance(pid, str) or not re.fullmatch(r"[a-zA-Z0-9-]{1,100}", pid):
        raise HTTPException(502, "The engine did not accept the workflow.")
    handle = secrets.token_hex(16)
    jobs[handle] = (pid, now + 3600)
    return {"job": handle}


@router.get("/video/{handle}")
def read_video(handle: str):
    record = jobs.get(handle)
    if not record or record[1] < time.monotonic():
        raise HTTPException(404, "Video job expired or unknown.")
    pid = record[0]
    entry = call("COMFY", "/history/" + pid, limit=2 * 1024 * 1024).get(pid)
    if not entry:
        return {"status": "pending"}
    if entry.get("status", {}).get("status_str") == "error":
        jobs.pop(handle, None)
        raise HTTPException(502, "ComfyUI reported a workflow error.")
    for node in entry.get("outputs", {}).values():
        for group in ("videos", "gifs", "images"):
            for item in node.get(group, []):
                name = str(item.get("filename", ""))
                mime = {".webm": "video/webm", ".mp4": "video/mp4", ".gif": "image/gif"}.get(Path(name).suffix.lower())
                if not mime or item.get("type") != "output":
                    continue
                params = parse.urlencode({k: str(item.get(k, "")) for k in ("filename", "subfolder", "type")})
                data = call("COMFY", "/view?" + params, binary=True)
                jobs.pop(handle, None)
                return Response(data, media_type=mime)
    raise HTTPException(502, "Workflow completed without a supported video or GIF output.")


@router.post("/vision")
def vision(body: Vision):
    model = os.getenv("AERIUM_VISION_MODEL", "").strip()
    if not model:
        raise HTTPException(503, "Set AERIUM_VISION_MODEL and AERIUM_OLLAMA_VISION_URL to use local image analysis.")
    try:
        jpg = base64.b64decode(body.image, validate=True)
        if not jpg.startswith(b"\xff\xd8"):
            raise ValueError
    except (ValueError, binascii.Error):
        raise HTTPException(422, "Send a JPEG snapshot.") from None
    result = call("OLLAMA_VISION", "/api/chat", {"model": model, "messages": [{"role": "user", "content": body.prompt, "images": [body.image]}], "stream": False})
    text = result.get("message", {}).get("content")
    if not isinstance(text, str) or not text.strip():
        raise HTTPException(502, "The vision model returned no text.")
    return {"text": text}


@router.post("/transcribe")
def transcribe(audio: bytes = Body(media_type="audio/wav")):
    engine("WHISPER")
    if len(audio) > 8 * 1024 * 1024:
        raise HTTPException(413, "Trim this WAV recording below 8 MiB.")
    if not audio.startswith(b"RIFF") or audio[8:12] != b"WAVE":
        raise HTTPException(422, "Transcription accepts WAV recordings.")
    boundary = "aerium" + secrets.token_hex(16)
    parts = [f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="clip.wav"\r\nContent-Type: audio/wav\r\n\r\n'.encode(), audio, f'\r\n--{boundary}--\r\n'.encode()]
    value = call("WHISPER", "/inference", b"".join(parts), "multipart/form-data; boundary=" + boundary, limit=1024 * 1024)
    if not isinstance(value.get("text"), str):
        raise HTTPException(502, "The local transcriber returned an unsupported response.")
    return {"text": value["text"]}
