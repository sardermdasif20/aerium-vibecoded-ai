"""Bounded formats exchanged by the professional studios."""
from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

Text = Annotated[str, Field(max_length=8192)]
Short = Annotated[str, Field(max_length=240)]
Cell = Annotated[str, Field(max_length=2048)]
Row = Annotated[list[Cell], Field(max_length=64)]
Grid = Annotated[list[Row], Field(max_length=2000)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Block(Input):
    kind: Literal["paragraph", "heading", "bullet", "quote", "table", "image"] = "paragraph"
    text: Text = ""
    bold: bool = False
    italic: bool = False
    rows: list[Row] = Field(default_factory=list, max_length=50)
    image: str = Field("", max_length=750000)


class Document(Input):
    title: Short
    blocks: list[Block] = Field(min_length=1, max_length=250)


class Workbook(Input):
    title: Short
    rows: Grid


class Slide(Input):
    title: Short
    body: Text = ""
    notes: Text = ""
    layout: Literal["editorial", "title", "statement"] = "editorial"


class Deck(Input):
    title: Short
    theme: Literal["tidal", "garden", "dusk"] = "tidal"
    slides: list[Slide] = Field(min_length=1, max_length=100)


class Upload(Input):
    content: str = Field(min_length=1, max_length=8000000)


class PDFEdit(Input):
    files: list[Upload] = Field(min_length=1, max_length=5)
    pages: list[tuple[int,int]] = Field(min_length=1, max_length=400)
    note: Short = ""
    note_page: int = Field(default=1, ge=1)


class Analysis(Input):
    rows: Grid
    x: int = Field(default=0, ge=0, le=63)
    y: int = Field(default=1, ge=0, le=63)
    method: Literal["summary", "regression", "clusters", "classification"] = "summary"
    groups: int = Field(default=3, ge=2, le=8)


class Query(Input):
    rows: Grid
    sql: str = Field(min_length=1, max_length=4096)
