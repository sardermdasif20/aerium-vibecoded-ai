"""Subprocess boundary for untrusted PDFs; receives bytes only from stdin."""
import io
import json
import sys

try:
    import resource
    if sys.platform.startswith("linux"):  # macOS refuses address-space limits
        resource.setrlimit(resource.RLIMIT_AS, (400_000_000, 400_000_000))
    resource.setrlimit(resource.RLIMIT_CPU, (8, 8))
except ImportError:
    pass

from pypdf import PdfReader

if __name__ == "__main__":
    pdf = PdfReader(io.BytesIO(sys.stdin.buffer.read(2_000_001)), strict=False)
    if pdf.is_encrypted:
        sys.exit(2)
    total = len(pdf.pages)
    pages = []
    for number in range(min(25, total)):
        extracted = pdf.pages[number].extract_text() or ""
        pages.append({"page": number + 1, "text": extracted[:6000]})
    print(json.dumps({"pages": pages, "page_count": total, "limits": "First 25 pages, up to 6000 characters per page."}))
