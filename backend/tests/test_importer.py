from __future__ import annotations

import io

import pytest
from docx import Document as DocxDocument

from app.errors import AppError
from app.services.document_json import extract_plain_text
from app.services.importer import parse_uploaded_file


def _make_docx_bytes() -> bytes:
    doc = DocxDocument()
    doc.add_heading("Project Brief", level=1)
    p = doc.add_paragraph()
    p.add_run("Bold lead ").bold = True
    p.add_run("and ").italic = True
    u_run = p.add_run("underlined note")
    u_run.underline = True
    doc.add_paragraph("First bullet item", style="List Bullet")
    doc.add_paragraph("First numbered item", style="List Number")
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def test_import_txt_preserves_paragraphs() -> None:
    title, content = parse_uploaded_file("meeting_notes.txt", b"Line one\nLine two\n\nSecond paragraph")
    assert title == "meeting notes"
    assert content["type"] == "doc"
    assert len(content["content"]) == 2
    assert "Second paragraph" in extract_plain_text(content)


def test_import_markdown_formats_and_strips_html() -> None:
    raw = (
        b"# Launch Plan\n\n"
        b"This has **bold** and *italic* text.\n\n"
        b"- Alpha\n- Beta\n\n"
        b"1. One\n2. Two\n\n"
        b"<script>alert('xss')</script>\n"
    )
    title, content = parse_uploaded_file("launch-plan.md", raw)
    assert title == "launch-plan"
    node_types = [n["type"] for n in content["content"]]
    assert "heading" in node_types
    assert "bulletList" in node_types
    assert "orderedList" in node_types
    plain = extract_plain_text(content)
    assert "alert('xss')" not in plain
    assert "<script>" not in plain


def test_import_docx_preserves_headings_marks_and_lists() -> None:
    title, content = parse_uploaded_file("brief.docx", _make_docx_bytes())
    assert title == "brief"
    node_types = [n["type"] for n in content["content"]]
    assert "heading" in node_types
    assert "bulletList" in node_types
    assert "orderedList" in node_types

    para = next(n for n in content["content"] if n["type"] == "paragraph")
    marks_found = {m["type"] for child in para["content"] for m in child.get("marks", [])}
    assert {"bold", "italic", "underline"}.issubset(marks_found)


def test_rejects_disguised_non_zip_docx() -> None:
    with pytest.raises(AppError) as exc:
        parse_uploaded_file("fake.docx", b"not actually a zip archive")
    assert exc.value.code == "INVALID_DOCX"


def test_rejects_unsupported_extension_and_oversized_file() -> None:
    with pytest.raises(AppError) as exc_ext:
        parse_uploaded_file("report.pdf", b"%PDF-1.4 data")
    assert exc_ext.value.code == "UNSUPPORTED_FILE_TYPE"

    with pytest.raises(AppError) as exc_size:
        parse_uploaded_file("huge.txt", b"a" * (5 * 1024 * 1024 + 1))
    assert exc_size.value.code == "FILE_TOO_LARGE"
