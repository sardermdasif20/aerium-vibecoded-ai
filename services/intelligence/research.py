"""Fixed-origin retrieval and bounded, isolated text extraction."""
import asyncio
import base64
import html
import json
import re
import sys
from pathlib import Path
from urllib.parse import quote

import httpx
from fastapi import HTTPException
from pydantic import Field

from .providers import StrictModel


class Search(StrictModel):
    query: str = Field(min_length=2, max_length=400)


class Document(StrictModel):
    filename: str = Field(min_length=1, max_length=160)
    data: str = Field(max_length=2800000)


def plain(value):
    return html.unescape(re.sub(r"<[^>]{0,512}>", "", str(value))).strip()


async def _catalog(c, query):
    r = await c.get("https://api.crossref.org/works", params={"query.bibliographic": query, "rows": 5,
                    "select": "DOI,title,author,published,abstract,container-title,type"})
    r.raise_for_status()
    results = []
    for item in r.json()["message"]["items"]:
        if not item.get("title") or not item.get("DOI"):
            continue
        authors = [plain(" ".join(filter(None, (a.get("given"), a.get("family"))))) for a in item.get("author", [])[:5]]
        dates = item.get("published", {}).get("date-parts", [[]])
        results.append({"title": plain(item["title"][0]), "url": "https://doi.org/" + quote(item["DOI"], safe="/"),
                        "origin": "Crossref", "kind": item.get("type", "Publication"), "authors": ", ".join(authors),
                        "date": "-".join(map(str, dates[0])) if dates else "",
                        "excerpt": plain(item.get("abstract", ""))[:4500]})
    return results


async def _encyclopedia(c, query):
    r = await c.get("https://en.wikipedia.org/w/api.php", params={"action": "query", "generator": "search",
                    "gsrsearch": query, "gsrlimit": 4, "prop": "extracts", "exintro": 1, "explaintext": 1,
                    "exchars": 2200, "format": "json", "formatversion": 2})
    r.raise_for_status()
    data = r.json()
    if "error" in data:
        raise ValueError("Reference service returned an error")
    return [{"title": item["title"], "url": "https://en.wikipedia.org/?curid=" + str(int(item["pageid"])),
             "origin": "Wikipedia", "kind": "Encyclopedia introduction", "excerpt": item.get("extract", "")[:2200],
             "authors": "Wikipedia contributors", "date": ""} for item in data.get("query", {}).get("pages", [])]


async def search(q: Search):
    async with httpx.AsyncClient(timeout=15, follow_redirects=False, headers={"User-Agent": "AERIUM-Research/1.0 (local research workspace)"}) as c:
        both = await asyncio.gather(_catalog(c, q.query), _encyclopedia(c, q.query), return_exceptions=True)
    sources, problems = [], []
    for name, result in zip(("Crossref", "Wikipedia"), both):
        if isinstance(result, BaseException):
            problems.append(f"{name} could not supply results")
        else:
            sources.extend(result)
    if len(problems) == 2:
        raise HTTPException(502, "Both source indexes are unavailable. Local documents remain available.")
    return {"sources": sources, "warnings": problems}


async def extract(q: Document):
    try:
        raw = base64.b64decode(q.data, validate=True)
    except ValueError:
        raise HTTPException(422, "Invalid file encoding")
    if len(raw) > 2_000_000 or not raw.startswith(b"%PDF-"):
        raise HTTPException(422, "Choose a PDF under 2 MB")
    process = await asyncio.create_subprocess_exec(sys.executable, "-I", str(Path(__file__).with_name("pdf_reader.py")),
              stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL)
    try:
        output, _ = await asyncio.wait_for(process.communicate(raw), 12)
    except (TimeoutError, asyncio.CancelledError) as error:
        process.kill()
        await process.wait()
        if isinstance(error, asyncio.CancelledError):
            raise
        raise HTTPException(422, "Document exceeded the extraction time limit")
    if process.returncode:
        raise HTTPException(422, "PDF could not be read. Encrypted or oversized documents are unsupported.")
    return json.loads(output)
