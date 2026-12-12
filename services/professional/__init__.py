"""Professional studio HTTP operations. All jobs use only the request's content."""
import base64
import json
import sqlite3
import subprocess
import sys
from pathlib import Path
from typing import Literal
from fastapi import APIRouter, HTTPException, Response

from .models import Analysis, Document, Deck, Workbook, Upload, PDFEdit, Query
from .analysis import analyze, query

router=APIRouter(prefix="/api/professional",tags=["Professional studios"])
TYPES={
    "docx":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "xlsx":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "pptx":"application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "pdf":"application/pdf"
}


def attachment(value,fmt):
    return Response(value,media_type=TYPES[fmt],headers={"Content-Disposition":f'attachment; filename="Aerium.{fmt}"'})


def convert(fn,data,fmt):
    try:
        return attachment(fn(data),fmt)
    except (ValueError,TypeError,OverflowError) as err:
        raise HTTPException(422,"Document content could not be exported. Check its length and formatting.") from err
    except Exception as err:
        raise HTTPException(422,"The layout could not fit the requested export.") from err


def parse(op,data):
    try:
        child=subprocess.run([sys.executable,str(Path(__file__).with_name("worker.py"))],
                             input=json.dumps({"op":op,"data":data.model_dump()}),text=True,
                             encoding="utf-8",capture_output=True,timeout=12,check=True)
        result=json.loads(child.stdout)
    except (subprocess.SubprocessError,json.JSONDecodeError) as err:
        raise HTTPException(422,"Document exceeded processing limits or could not be parsed.") from err
    if "error" in result: raise HTTPException(422,result["error"])
    return result["result"]


@router.post("/writer/{fmt}")
def writer_export(fmt:Literal["docx","pdf"],data:Document):
    from . import documents
    return convert(documents.docx if fmt=="docx" else documents.doc_pdf,data,fmt)


@router.post("/sheets/xlsx")
def sheets_export(data:Workbook):
    from .documents import xlsx
    return convert(xlsx,data,"xlsx")


@router.post("/sheets/import")
def sheets_import(data:Upload):
    return parse("read-xlsx",data)


@router.post("/slides/{fmt}")
def slide_export(fmt:Literal["pdf","pptx"],data:Deck):
    from . import documents
    return convert(documents.pptx if fmt=="pptx" else documents.deck_pdf,data,fmt)


@router.post("/pdf/inspect")
def pdf_inspect(data:Upload):
    return parse("read-pdf",data)


@router.post("/pdf/assemble")
def pdf_assemble(data:PDFEdit):
    result=parse("edit-pdf",data)
    return attachment(base64.b64decode(result["file"]),"pdf")


@router.post("/data/analyze")
def data_analyze(data:Analysis):
    try:
        return analyze(data)
    except (ValueError,OverflowError) as err:
        raise HTTPException(422,str(err)) from err


@router.post("/data/query")
def data_query(data:Query):
    try:
        return query(data)
    except (ValueError,sqlite3.Error) as err:
        raise HTTPException(422,str(err)) from err
