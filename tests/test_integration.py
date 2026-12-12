"""Cross-studio regression tests with real, in-memory office documents."""
import base64
import io
import unittest

from docx import Document
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from pptx import Presentation
from pypdf import PdfReader

from services.core.app import app

HEADERS={"X-Aerium-Request":"workspace"}


class Formats(unittest.TestCase):
    def setUp(self):
        self.client=TestClient(app,base_url="http://localhost",headers=HEADERS)
        self.addCleanup(self.client.close)

    def send(self,path,data):
        r=self.client.post(path,json=data)
        self.assertEqual(r.status_code,200,r.text[:300] if r.status_code!=200 else "")
        return r

    def test_writer_pdf_extract_in_research(self):
        body={"title":"Tidal records","blocks":[{"kind":"paragraph","text":"Local workspace handoff"}]}
        output=self.send("/api/professional/writer/pdf",body).content
        self.assertIn("Local workspace handoff",PdfReader(io.BytesIO(output)).pages[0].extract_text())
        response=self.send("/api/intelligence/extract",{"filename":"writer.pdf","data":base64.b64encode(output).decode()})
        self.assertIn("Local workspace handoff",response.text)
        blob=self.send("/api/professional/writer/docx",body).content
        self.assertIn("Local workspace handoff",[p.text for p in Document(io.BytesIO(blob)).paragraphs])

    def test_editable_sheet_and_slides(self):
        sheet=self.send("/api/professional/sheets/xlsx",{"title":"Calculations","rows":[["Value","Count"],["3","=A2+7"]]}).content
        self.assertEqual(load_workbook(io.BytesIO(sheet)).active["B2"].value,"=A2+7")
        deck=self.send("/api/professional/slides/pptx",{"title":"Overview","slides":[{"title":"Plan","body":"Review sources","notes":"Show article"}]}).content
        page=Presentation(io.BytesIO(deck)).slides[0]
        self.assertTrue(any("Review sources" in getattr(s,"text","") for s in page.shapes))
        self.assertIn("Show article",page.notes_slide.notes_text_frame.text)
