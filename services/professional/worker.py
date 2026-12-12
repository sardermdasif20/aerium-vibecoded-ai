"""Run complex import parsers with a wall-clock timeout imposed by the caller."""
import base64
import io
import json
import sys
import zipfile


def decoded(encoded):
    return io.BytesIO(base64.b64decode(encoded, validate=True))


def process(op, data):
    if op=="read-xlsx":
        from openpyxl import load_workbook
        buf=decoded(data["content"])
        with zipfile.ZipFile(buf) as archive:
            entries=archive.infolist()
            if len(entries)>1000 or sum(e.file_size for e in entries)>30_000_000:
                raise ValueError("Workbook exceeds the unpacked size limit.")
            if any("vbaproject" in e.filename.lower() for e in entries):
                raise ValueError("Macro-enabled workbooks are unsupported.")
        book=load_workbook(buf,read_only=True,data_only=False,keep_links=False)
        try:
            sheet=book.active
            if (sheet.max_column or 0)>64 or (sheet.max_row or 0)>2000:
                raise ValueError("Choose a workbook with up to 2,000 rows and 64 columns.")
            rows=[]
            for row in sheet.values:
                if len(row)>64 or len(rows)>=2000:
                    raise ValueError("Workbook dimensions exceed limits.")
                values=["" if value is None else str(value) for value in row]
                if any(len(v)>2048 for v in values):
                    raise ValueError("Workbook cells must fit in 2,048 characters.")
                rows.append(values)
            return {"title":sheet.title,"rows":rows}
        finally:
            book.close()
    from pypdf import PdfReader, PdfWriter
    def pdf(upload):
        reader=PdfReader(decoded(upload["content"]),strict=False)
        if reader.is_encrypted: raise ValueError("Unlock the PDF before importing.")
        if len(reader.pages)>400: raise ValueError("PDF exceeds the 400-page limit.")
        return reader
    if op=="read-pdf":
        reader=pdf(data)
        pages=[]
        remaining=500_000
        for page in reader.pages:
            contents=page.get_contents()
            if contents and len(contents.get_data()) > 8_000_000:
                raise ValueError("PDF page content exceeds the import limit.")
            text=page.extract_text() or ""
            cut=text[:min(remaining,32_000)]
            pages.append({"page":len(pages)+1,"text":cut,"truncated":len(cut)<len(text)})
            remaining-=len(cut)
        return {"pages":pages}
    if op=="edit-pdf":
        from pypdf.annotations import Text as Note
        readers=[pdf(upload) for upload in data["files"]]
        writer=PdfWriter()
        for index,page in data["pages"]:
            if not (0<=index<len(readers) and 1<=page<=len(readers[index].pages)):
                raise ValueError("A selected page is outside its document.")
            writer.add_page(readers[index].pages[page-1],excluded_keys=["/Annots","/AA","/A"])
        if data.get("note"):
            page=data["note_page"]-1
            if not (0<=page<len(writer.pages)): raise ValueError("Choose a note page in the exported document.")
            writer.add_annotation(page,Note(rect=(20,20,45,45),text=data["note"],open=False))
        buf=io.BytesIO()
        writer.write(buf)
        if buf.tell()>12_000_000: raise ValueError("Export exceeds the 12 MB limit.")
        return {"file":base64.b64encode(buf.getvalue()).decode("ascii")}
    raise ValueError("Unknown format operation.")


def main():
    if sys.platform.startswith("linux"):
        import resource
        resource.setrlimit(resource.RLIMIT_AS,(448*1024**2,448*1024**2))
        resource.setrlimit(resource.RLIMIT_CPU,(9,10))
    try:
        job=json.load(sys.stdin)
        print(json.dumps({"result":process(job["op"],job["data"])}))
    except (Exception,MemoryError) as error:
        # Keep exception details from third-party parsers off the wire.
        message=str(error) if type(error) is ValueError and str(error).startswith(("Choose ","PDF exceeds","PDF page","Export exceeds","Unlock ","A selected","Workbook","Macro-enabled")) else "Unable to process this document within the supported limits."
        print(json.dumps({"error":message}))

if __name__=="__main__":
    main()
