from __future__ import annotations

import io
import re
from pathlib import Path
from typing import Any
from zipfile import BadZipFile

from docx import Document as DocxDocument
from docx.enum.text import WD_UNDERLINE
from docx.oxml.ns import qn
from docx.opc.exceptions import PackageNotFoundError
from markdown_it import MarkdownIt
from markdown_it.token import Token

from app.config import get_settings
from app.errors import AppError
from app.services.document_json import validate_and_sanitize_doc

ALLOWED_EXTENSIONS = {".txt", ".md", ".docx"}
DOCX_ZIP_MAGIC = b"PK\x03\x04"


def derive_document_title(filename: str | None, override_title: str | None = None) -> str:
    max_len = get_settings().max_title_length
    if override_title and override_title.strip():
        return " ".join(override_title.strip().split())[:max_len]
    base = Path(filename or "Imported Document").stem
    cleaned = re.sub(r"[_]+", " ", base)
    cleaned = " ".join(cleaned.split()).strip()
    if not cleaned:
        return "Imported Document"
    return cleaned[:max_len]


def _text_node(text: str, marks: list[str] | None = None) -> dict[str, Any]:
    node: dict[str, Any] = {"type": "text", "text": text}
    if marks:
        unique_marks = list(dict.fromkeys(marks))
        node["marks"] = [{"type": m} for m in unique_marks]
    return node


def _parse_txt(raw_bytes: bytes) -> dict[str, Any]:
    try:
        text = raw_bytes.decode("utf-8")
    except UnicodeDecodeError:
        text = raw_bytes.decode("latin-1", errors="replace")

    normalized = text.replace("\r\n", "\n").replace("\r", "\n").strip()
    if not normalized:
        raise AppError(
            status_code=400,
            code="EMPTY_FILE",
            message="The uploaded file contains no readable text.",
        )

    blocks = re.split(r"\n{2,}", normalized)
    content: list[dict[str, Any]] = []
    for block in blocks:
        lines = block.split("\n")
        para_children: list[dict[str, Any]] = []
        for idx, line in enumerate(lines):
            if idx > 0:
                para_children.append({"type": "hardBreak"})
            if line:
                para_children.append(_text_node(line))
        if para_children:
            content.append({"type": "paragraph", "content": para_children})

    if not content:
        raise AppError(
            status_code=400,
            code="EMPTY_FILE",
            message="The uploaded file contains no readable text.",
        )
    return {"type": "doc", "content": content}


def _parse_inline_markdown(children: list[Token]) -> list[dict[str, Any]]:
    nodes: list[dict[str, Any]] = []
    mark_stack: list[str] = []

    for tok in children:
        t = tok.type
        if t == "strong_open":
            mark_stack.append("bold")
        elif t == "strong_close":
            if "bold" in mark_stack:
                mark_stack.remove("bold")
        elif t == "em_open":
            mark_stack.append("italic")
        elif t == "em_close":
            if "italic" in mark_stack:
                mark_stack.remove("italic")
        elif t == "s_open":
            mark_stack.append("strike")
        elif t == "s_close":
            if "strike" in mark_stack:
                mark_stack.remove("strike")
        elif t == "code_inline":
            if tok.content:
                nodes.append(_text_node(tok.content, [*mark_stack, "code"]))
        elif t == "text":
            if tok.content:
                nodes.append(_text_node(tok.content, mark_stack))
        elif t in ("softbreak", "hardbreak"):
            nodes.append({"type": "hardBreak"})
        elif t == "html_inline":
            # Never emit raw HTML from imported markdown.
            continue
    return nodes


def _parse_markdown(raw_bytes: bytes) -> dict[str, Any]:
    try:
        text = raw_bytes.decode("utf-8")
    except UnicodeDecodeError:
        text = raw_bytes.decode("latin-1", errors="replace")

    if not text.strip():
        raise AppError(
            status_code=400,
            code="EMPTY_FILE",
            message="The uploaded Markdown file is empty.",
        )

    # Enable html tokenization strictly so our AST walker can drop html_block / html_inline tokens cleanly
    # instead of emitting raw HTML tags as literal paragraph text.
    md = MarkdownIt("commonmark", {"html": True, "breaks": False})
    tokens = md.parse(text)

    root: dict[str, Any] = {"type": "doc", "content": []}
    stack: list[dict[str, Any]] = [root]

    i = 0
    while i < len(tokens):
        tok = tokens[i]
        t = tok.type

        if t == "heading_open":
            level = int(tok.tag[1]) if len(tok.tag) == 2 and tok.tag[1].isdigit() else 1
            level = max(1, min(3, level))
            node: dict[str, Any] = {"type": "heading", "attrs": {"level": level}, "content": []}
            stack[-1].setdefault("content", []).append(node)
            stack.append(node)
        elif t == "heading_close":
            if len(stack) > 1:
                stack.pop()
        elif t == "paragraph_open":
            node = {"type": "paragraph", "content": []}
            stack[-1].setdefault("content", []).append(node)
            stack.append(node)
        elif t == "paragraph_close":
            if len(stack) > 1:
                stack.pop()
        elif t == "bullet_list_open":
            node = {"type": "bulletList", "content": []}
            stack[-1].setdefault("content", []).append(node)
            stack.append(node)
        elif t == "bullet_list_close":
            if len(stack) > 1:
                stack.pop()
        elif t == "ordered_list_open":
            start = tok.attrGet("start")
            attrs = {"start": int(start)} if start and str(start).isdigit() else {"start": 1}
            node = {"type": "orderedList", "attrs": attrs, "content": []}
            stack[-1].setdefault("content", []).append(node)
            stack.append(node)
        elif t == "ordered_list_close":
            if len(stack) > 1:
                stack.pop()
        elif t == "list_item_open":
            node = {"type": "listItem", "content": []}
            stack[-1].setdefault("content", []).append(node)
            stack.append(node)
        elif t == "list_item_close":
            if len(stack) > 1:
                stack.pop()
        elif t == "blockquote_open":
            node = {"type": "blockquote", "content": []}
            stack[-1].setdefault("content", []).append(node)
            stack.append(node)
        elif t == "blockquote_close":
            if len(stack) > 1:
                stack.pop()
        elif t == "hr":
            stack[-1].setdefault("content", []).append({"type": "horizontalRule"})
        elif t == "fence" or t == "code_block":
            code_text = tok.content.rstrip("\n")
            if code_text:
                stack[-1].setdefault("content", []).append(
                    {"type": "paragraph", "content": [_text_node(code_text, ["code"])]}
                )
        elif t == "inline" and tok.children:
            inlines = _parse_inline_markdown(tok.children)
            if inlines:
                stack[-1].setdefault("content", []).extend(inlines)
        i += 1

    # Drop completely empty top-level nodes created by stripped HTML-only blocks
    root["content"] = [
        n for n in root.get("content", []) if n.get("type") == "horizontalRule" or n.get("content")
    ]
    if not root["content"]:
        raise AppError(
            status_code=400,
            code="EMPTY_FILE",
            message="The uploaded Markdown file contains no supported text content.",
        )
    return root


def _build_docx_list_type_map(doc: DocxDocument) -> dict[tuple[str, str], str]:
    mapping: dict[tuple[str, str], str] = {}
    try:
        numbering_part = doc.part.numbering_part
        numbering_elem = numbering_part.numbering_definitions._numbering
    except Exception:
        return mapping

    abstract_fmts: dict[tuple[str, str], str] = {}
    for abs_num in numbering_elem.findall(qn("w:abstractNum")):
        abs_id = abs_num.get(qn("w:abstractNumId"))
        if not abs_id:
            continue
        for lvl in abs_num.findall(qn("w:lvl")):
            ilvl = lvl.get(qn("w:ilvl"), "0")
            num_fmt_el = lvl.find(qn("w:numFmt"))
            fmt = num_fmt_el.get(qn("w:val"), "bullet") if num_fmt_el is not None else "bullet"
            is_ordered = fmt in ("decimal", "lowerLetter", "upperLetter", "lowerRoman", "upperRoman")
            abstract_fmts[(abs_id, ilvl)] = "orderedList" if is_ordered else "bulletList"

    for num in numbering_elem.findall(qn("w:num")):
        num_id = num.get(qn("w:numId"))
        abs_ref = num.find(qn("w:abstractNumId"))
        if not num_id or abs_ref is None:
            continue
        abs_id = abs_ref.get(qn("w:val"))
        if not abs_id:
            continue
        for (k_abs, ilvl), list_type in abstract_fmts.items():
            if k_abs == abs_id:
                mapping[(num_id, ilvl)] = list_type
    return mapping


def _get_docx_list_type(paragraph, list_map: dict[tuple[str, str], str]) -> str | None:  # type: ignore[no-untyped-def]
    p_pr = paragraph._p.pPr
    if p_pr is not None:
        num_pr = p_pr.find(qn("w:numPr"))
        if num_pr is not None:
            num_id_el = num_pr.find(qn("w:numId"))
            ilvl_el = num_pr.find(qn("w:ilvl"))
            num_id = num_id_el.get(qn("w:val")) if num_id_el is not None else None
            ilvl = ilvl_el.get(qn("w:val")) if ilvl_el is not None else "0"
            if num_id and num_id != "0":
                return list_map.get((num_id, ilvl), "bulletList")

    style_name = (paragraph.style.name if paragraph.style else "").lower()
    if "list number" in style_name or "numbered" in style_name:
        return "orderedList"
    if "list bullet" in style_name or "bullet" in style_name:
        return "bulletList"
    return None


def _get_docx_heading_level(paragraph) -> int | None:  # type: ignore[no-untyped-def]
    style_name = (paragraph.style.name if paragraph.style else "").strip().lower()
    if style_name == "title":
        return 1
    match = re.match(r"heading\s+([1-6])", style_name)
    if match:
        return max(1, min(3, int(match.group(1))))
    return None


def _extract_docx_inlines(paragraph) -> list[dict[str, Any]]:  # type: ignore[no-untyped-def]
    nodes: list[dict[str, Any]] = []
    for run in paragraph.runs:
        text = run.text
        if not text:
            continue
        marks: list[str] = []
        if run.bold:
            marks.append("bold")
        if run.italic:
            marks.append("italic")
        if run.underline and run.underline != WD_UNDERLINE.NONE:
            marks.append("underline")
        nodes.append(_text_node(text, marks))
    if not nodes and paragraph.text.strip():
        nodes.append(_text_node(paragraph.text))
    return nodes


def _parse_docx(raw_bytes: bytes) -> dict[str, Any]:
    if not raw_bytes.startswith(DOCX_ZIP_MAGIC):
        raise AppError(
            status_code=400,
            code="INVALID_DOCX",
            message="The uploaded file is not a valid .docx document.",
        )

    try:
        doc = DocxDocument(io.BytesIO(raw_bytes))
    except (BadZipFile, PackageNotFoundError, KeyError, ValueError) as exc:
        raise AppError(
            status_code=400,
            code="INVALID_DOCX",
            message="Could not read this .docx file. It may be corrupted or password-protected.",
        ) from exc

    list_map = _build_docx_list_type_map(doc)
    content: list[dict[str, Any]] = []
    active_list_type: str | None = None
    active_list_items: list[dict[str, Any]] = []

    def flush_list() -> None:
        nonlocal active_list_type, active_list_items
        if active_list_type and active_list_items:
            node: dict[str, Any] = {"type": active_list_type, "content": active_list_items}
            if active_list_type == "orderedList":
                node["attrs"] = {"start": 1}
            content.append(node)
        active_list_type = None
        active_list_items = []

    for para in doc.paragraphs:
        inlines = _extract_docx_inlines(para)
        if not inlines:
            flush_list()
            continue

        list_type = _get_docx_list_type(para, list_map)
        if list_type:
            if active_list_type and active_list_type != list_type:
                flush_list()
            active_list_type = list_type
            active_list_items.append(
                {
                    "type": "listItem",
                    "content": [{"type": "paragraph", "content": inlines}],
                }
            )
            continue

        flush_list()
        heading_level = _get_docx_heading_level(para)
        if heading_level:
            content.append(
                {"type": "heading", "attrs": {"level": heading_level}, "content": inlines}
            )
        else:
            content.append({"type": "paragraph", "content": inlines})

    flush_list()

    if not content:
        raise AppError(
            status_code=400,
            code="EMPTY_FILE",
            message="The uploaded .docx file contains no readable text.",
        )
    return {"type": "doc", "content": content}


def parse_uploaded_file(filename: str | None, raw_bytes: bytes) -> tuple[str, dict[str, Any]]:
    settings = get_settings()
    if not filename:
        raise AppError(
            status_code=400,
            code="MISSING_FILENAME",
            message="Please choose a file to import.",
        )

    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise AppError(
            status_code=400,
            code="UNSUPPORTED_FILE_TYPE",
            message=f"Unsupported file type '{ext or 'unknown'}'. Allowed types: .txt, .md, .docx.",
        )

    if len(raw_bytes) == 0:
        raise AppError(
            status_code=400,
            code="EMPTY_FILE",
            message="The uploaded file is empty.",
        )

    if len(raw_bytes) > settings.max_upload_bytes:
        raise AppError(
            status_code=400,
            code="FILE_TOO_LARGE",
            message="File exceeds the 5 MB upload limit.",
        )

    if ext == ".txt":
        doc_json = _parse_txt(raw_bytes)
    elif ext == ".md":
        doc_json = _parse_markdown(raw_bytes)
    else:
        doc_json = _parse_docx(raw_bytes)

    return derive_document_title(filename), validate_and_sanitize_doc(doc_json)
