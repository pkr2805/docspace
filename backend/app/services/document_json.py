from __future__ import annotations

from typing import Any

from app.errors import AppError

ALLOWED_NODE_TYPES = {
    "doc",
    "paragraph",
    "heading",
    "text",
    "bulletList",
    "orderedList",
    "listItem",
    "taskList",
    "taskItem",
    "hardBreak",
    "horizontalRule",
    "blockquote",
}

ALLOWED_MARK_TYPES = {
    "bold",
    "italic",
    "underline",
    "strike",
    "code",
}

ALLOWED_BULLET_STYLES = {"disc", "circle", "square"}
ALLOWED_ORDERED_STYLES = {
    "decimal",
    "lower-alpha",
    "upper-alpha",
    "lower-roman",
    "upper-roman",
}
ALLOWED_TEXT_ALIGNS = {"left", "center", "right", "justify"}


def empty_document_json() -> dict[str, Any]:
    return {"type": "doc", "content": [{"type": "paragraph"}]}


def _sanitize_marks(raw_marks: Any) -> list[dict[str, Any]]:
    if not isinstance(raw_marks, list):
        return []
    cleaned: list[dict[str, Any]] = []
    seen: set[str] = set()
    for mark in raw_marks:
        if not isinstance(mark, dict):
            continue
        mtype = mark.get("type")
        if mtype in ALLOWED_MARK_TYPES and mtype not in seen:
            cleaned.append({"type": mtype})
            seen.add(mtype)
    return cleaned


def _sanitize_node(node: Any, depth: int = 0) -> dict[str, Any] | None:
    if depth > 24 or not isinstance(node, dict):
        return None
    ntype = node.get("type")
    if ntype not in ALLOWED_NODE_TYPES:
        return None

    if ntype == "text":
        text = node.get("text")
        if not isinstance(text, str):
            return None
        result: dict[str, Any] = {"type": "text", "text": text}
        marks = _sanitize_marks(node.get("marks"))
        if marks:
            result["marks"] = marks
        return result

    if ntype in ("hardBreak", "horizontalRule"):
        return {"type": ntype}

    result = {"type": ntype}
    raw_attrs = node.get("attrs") if isinstance(node.get("attrs"), dict) else {}

    if ntype == "heading":
        attrs: dict[str, Any] = {}
        level = raw_attrs.get("level", 1)
        if not isinstance(level, int) or level < 1 or level > 3:
            level = 1
        attrs["level"] = level
        indent = raw_attrs.get("indent", 0)
        if isinstance(indent, int) and 0 < indent <= 6:
            attrs["indent"] = indent
        text_align = raw_attrs.get("textAlign")
        if isinstance(text_align, str) and text_align in ALLOWED_TEXT_ALIGNS:
            attrs["textAlign"] = text_align
        result["attrs"] = attrs
    elif ntype == "paragraph":
        p_attrs: dict[str, Any] = {}
        indent = raw_attrs.get("indent", 0)
        if isinstance(indent, int) and 0 < indent <= 6:
            p_attrs["indent"] = indent
        text_align = raw_attrs.get("textAlign")
        if isinstance(text_align, str) and text_align in ALLOWED_TEXT_ALIGNS:
            p_attrs["textAlign"] = text_align
        if p_attrs:
            result["attrs"] = p_attrs
    elif ntype == "bulletList":
        list_style = raw_attrs.get("listStyle")
        if isinstance(list_style, str) and list_style in ALLOWED_BULLET_STYLES:
            result["attrs"] = {"listStyle": list_style}
    elif ntype == "orderedList":
        attrs = {}
        start = raw_attrs.get("start", 1)
        if isinstance(start, int) and start >= 1:
            attrs["start"] = start
        list_style = raw_attrs.get("listStyle")
        if isinstance(list_style, str) and list_style in ALLOWED_ORDERED_STYLES:
            attrs["listStyle"] = list_style
        if attrs:
            result["attrs"] = attrs
    elif ntype == "taskItem":
        checked = bool(raw_attrs.get("checked", False))
        result["attrs"] = {"checked": checked}

    raw_content = node.get("content")
    if isinstance(raw_content, list):
        children = [
            child
            for item in raw_content
            if (child := _sanitize_node(item, depth + 1)) is not None
        ]
        if children:
            result["content"] = children
    return result


def validate_and_sanitize_doc(content_json: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(content_json, dict) or content_json.get("type") != "doc":
        raise AppError(
            status_code=400,
            code="INVALID_DOCUMENT_JSON",
            message="Document content must be a valid ProseMirror doc object.",
        )
    sanitized = _sanitize_node(content_json, depth=0)
    if sanitized is None or sanitized.get("type") != "doc":
        raise AppError(
            status_code=400,
            code="INVALID_DOCUMENT_JSON",
            message="Document content could not be validated.",
        )
    if not sanitized.get("content"):
        sanitized["content"] = [{"type": "paragraph"}]
    return sanitized


def extract_plain_text(node: dict[str, Any]) -> str:
    chunks: list[str] = []

    def walk(cur: dict[str, Any]) -> None:
        ntype = cur.get("type")
        if ntype == "text":
            chunks.append(cur.get("text", ""))
            return
        if ntype == "hardBreak":
            chunks.append(" ")
            return
        for child in cur.get("content", []) or []:
            if isinstance(child, dict):
                walk(child)
        if ntype in ("paragraph", "heading", "listItem", "taskItem", "blockquote"):
            chunks.append("\n")

    walk(node)
    lines = [" ".join(line.split()) for line in "".join(chunks).splitlines()]
    return "\n".join(line for line in lines if line).strip()


def compute_word_count(plain_text: str) -> int:
    if not plain_text:
        return 0
    return len(plain_text.split())


def compute_snippet(plain_text: str, max_len: int = 120) -> str:
    collapsed = " ".join(plain_text.split())
    if len(collapsed) <= max_len:
        return collapsed
    return collapsed[: max_len - 1].rstrip() + "…"
