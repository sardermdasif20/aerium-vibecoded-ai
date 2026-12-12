"""Native Office and PDF exports. User content is passed as text, never raw XML."""
import base64
import io
import re
from xml.sax.saxutils import escape

from docx import Document as Word
from docx.shared import Inches
from openpyxl import Workbook as Excel
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter
from PIL import Image, UnidentifiedImageError
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.util import Inches as SlideInches, Pt
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (Paragraph, Spacer, SimpleDocTemplate, Table, TableStyle,
                               Image as PDFImage)
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import simpleSplit
from .models import Document, Workbook, Deck

THEMES = {"tidal": ("0B3C51","CEF2EC"), "garden": ("26483A","E3EDC8"), "dusk": ("422F54","F4D9EB")}
REF = r'[A-Z]{1,2}[1-9][0-9]{0,3}'
FORMULA = re.compile(rf'=(?:(?:SUM|AVERAGE|MIN|MAX|COUNT)\({REF}:{REF}\)|{REF}\s*[+*/-]\s*(?:{REF}|[0-9]+(?:\.[0-9]+)?))\Z', re.I)
NUMBER = re.compile(r'-?(?:0|[1-9][0-9]{0,12})(?:\.[0-9]{1,12})?\Z')


def office_buffer(save):
    buffer = io.BytesIO()
    save(buffer)
    return buffer.getvalue()


def image_stream(content):
    if not content.startswith(("data:image/png;base64,", "data:image/jpeg;base64,")):
        raise ValueError("Choose a PNG or JPEG image.")
    try:
        raw = base64.b64decode(content.partition(",")[2], validate=True)
        with Image.open(io.BytesIO(raw)) as im:
            if im.format not in ("JPEG","PNG") or im.width * im.height > 4_000_000:
                raise ValueError("Image exceeds the four megapixel limit.")
            im.thumbnail((1200,900))
            result = io.BytesIO()
            im.convert("RGB").save(result, format="JPEG", quality=86)
            result.seek(0)
            return result
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise ValueError("The image could not be decoded.") from error


def docx(data: Document):
    word = Word()
    word.core_properties.title = data.title
    word.add_heading(data.title,0)
    for block in data.blocks:
        if block.kind == "table" and block.rows:
            cols = max(map(len,block.rows))
            if cols:
                table = word.add_table(rows=0, cols=cols)
                table.style = "Light Shading Accent 1"
                for values in block.rows:
                    row = table.add_row()
                    for cell, value in zip(row.cells, values):
                        cell.text = value
        elif block.kind == "image":
            word.add_picture(image_stream(block.image), width=Inches(4.5))
            word.add_paragraph(block.text, style="Caption")
        else:
            style = {"heading":"Heading 2", "bullet":"List Bullet", "quote":"Quote"}.get(block.kind, "Normal")
            run = word.add_paragraph(style=style).add_run(block.text)
            run.bold = block.bold or block.kind == "heading"
            run.italic = block.italic or block.kind == "quote"
    return office_buffer(word.save)


def doc_pdf(data: Document):
    styles = getSampleStyleSheet()
    para = lambda value, style="BodyText": Paragraph(escape(value).replace("\n","<br/>"),styles[style])
    story = [para(data.title,"Title"),Spacer(1,6*mm)]
    for block in data.blocks:
        if block.kind == "table" and any(block.rows):
            count = max(map(len,block.rows))
            rows = [[para(s) for s in row] + [""]*(count-len(row)) for row in block.rows]
            table = Table(rows,colWidths=[160*mm/count]*count,splitInRow=1)
            table.setStyle(TableStyle([("GRID",(0,0),(-1,-1),0.4,colors.lightgrey),("VALIGN",(0,0),(-1,-1),"TOP")]))
            story.append(table)
        elif block.kind == "image":
            pic = PDFImage(image_stream(block.image))
            factor = min(150*mm/pic.drawWidth,100*mm/pic.drawHeight,1)
            pic.drawHeight *= factor
            pic.drawWidth *= factor
            story.extend([pic,para(block.text,"Italic")])
        else:
            txt = escape(block.text).replace("\n","<br/>")
            if block.bold: txt = "<b>" + txt + "</b>"
            if block.italic or block.kind=="quote": txt = "<i>" + txt + "</i>"
            story.append(Paragraph(txt,styles["Heading2" if block.kind=="heading" else "BodyText"],bulletText="•" if block.kind=="bullet" else None))
        story.append(Spacer(1,2*mm))
    buf=io.BytesIO()
    SimpleDocTemplate(buf,pagesize=A4,title=data.title).build(story)
    return buf.getvalue()


def xlsx(data: Workbook):
    book = Excel()
    sheet = book.active
    sheet.title = re.sub(r'[\\/*?:\[\]]',' ',data.title).strip()[:31] or 'Sheet'
    widths = {}
    for i, row in enumerate(data.rows,1):
        for j, value in enumerate(row,1):
            cell = sheet.cell(i,j)
            if FORMULA.fullmatch(value):
                cell.value = value.upper()
            elif NUMBER.fullmatch(value):
                cell.value = float(value) if '.' in value else int(value)
            else:
                cell.value = value
                cell.data_type = "s"
            widths[j] = max(widths.get(j,12), min(len(value)+2,42))
            if i==1:
                cell.font=Font(name="Calibri",bold=True,color="FFFFFF")
                cell.fill=PatternFill("solid",fgColor="155568")
    for j,width in widths.items():
        sheet.column_dimensions[get_column_letter(j)].width = width
    sheet.freeze_panes="A2"
    return office_buffer(book.save)


def pptx(data: Deck):
    deck=Presentation()
    deck.slide_width=SlideInches(13.333)
    deck.slide_height=SlideInches(7.5)
    deck.core_properties.title=data.title
    dark,light=THEMES[data.theme]
    for i, page in enumerate(data.slides,1):
        slide=deck.slides.add_slide(deck.slide_layouts[6])
        fill=slide.background.fill
        fill.solid()
        fill.fore_color.rgb=RGBColor.from_string(light)
        def text(value,x,y,w,h,fontsize,bold=False):
            shape=slide.shapes.add_textbox(*(SlideInches(n) for n in (x,y,w,h)))
            shape.text_frame.word_wrap=True
            shape.text_frame.text=value
            for para in shape.text_frame.paragraphs:
                para.font.name="Aptos"
                para.font.size=Pt(fontsize)
                para.font.bold=bold
                para.font.color.rgb=RGBColor.from_string(dark)
            return shape
        line=slide.shapes.add_shape(MSO_SHAPE.RECTANGLE,SlideInches(.65),SlideInches(.65),SlideInches(.85),SlideInches(.07))
        line.fill.solid()
        line.fill.fore_color.rgb=RGBColor.from_string(dark)
        line.line.fill.background()
        text(data.title,.65,.82,10,.4,14)
        title_y=2.1 if page.layout=="title" else 1.48
        text(page.title,.65,title_y,12,1.4,42,True)
        text(page.body,.72,title_y+1.5,11.8,5-title_y,26 if page.layout=="statement" else 21)
        text(str(i),11.8,6.65,.8,.4,12)
        slide.notes_slide.notes_text_frame.text=page.notes
    return office_buffer(deck.save)


def deck_pdf(data: Deck):
    buf=io.BytesIO()
    width,height=landscape(A4)
    canvas=Canvas(buf,pagesize=(width,height))
    canvas.setTitle(data.title)
    dark,light=THEMES[data.theme]
    for i,slide in enumerate(data.slides,1):
        canvas.setFillColor(colors.HexColor('#'+light))
        canvas.rect(0,0,width,height,stroke=0,fill=1)
        canvas.setFillColor(colors.HexColor('#'+dark))
        canvas.setFont("Helvetica",11)
        canvas.drawString(40,height-44,data.title)
        y=height-(145 if slide.layout=="title" else 108)
        for value,font,size in [(slide.title,"Helvetica-Bold",28),(slide.body,"Helvetica",18)]:
            canvas.setFont(font,size)
            for paragraph in value.splitlines():
                for line in simpleSplit(paragraph,font,size,width-85):
                    if y<58:
                        raise ValueError("Slide text exceeds the PDF page. Split it across slides.")
                    canvas.drawString(40,y,line)
                    y-=size*1.35
            y-=18
        canvas.drawRightString(width-38,28,str(i))
        canvas.showPage()
    canvas.save()
    return buf.getvalue()
