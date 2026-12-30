# Architecture Note — Ajaia Docs

## 1. Objective & Prioritization
Given the **4–6 hour timebox**, I prioritized **depth, reliability, and clear product ergonomics** across the core workflow rather than shallow coverage of every Google Docs feature:

- **Prioritized:** Smooth rich-text editing with lossless JSON persistence, safe server-side file import (`.txt`, `.md`, `.docx`), real server-enforced access control (`owner`, `editor`, `viewer`), optimistic concurrency locking, fast reviewer testing (seeded switcher), clean error handling, and a cohesive visual system (Natural Green palette + reduced-motion-safe scroll cues).
- **Explicitly Deprioritized:** Real-time WebSocket/CRDT multi-cursor sync, comments/suggestion mode, image/binary blob attachments, and full password/SSO auth infrastructure. These carry disproportionate operational/testing cost for a single-afternoon slice.

## 2. System Overview

```mermaid
flowchart LR
    Browser["React SPA (Vite + shadcn/ui + Tiptap + GSAP)"] -->|"/api/* + HttpOnly Cookie"| FastAPI["FastAPI Backend (ASGI)"]
    FastAPI --> Pydantic["Pydantic v2 Validation"]
    FastAPI --> ACL["Cookie Auth + Role ACL"]
    FastAPI --> Importer["In-Memory Importer (.txt/.md/.docx -> ProseMirror JSON)"]
    FastAPI --> ORM["SQLAlchemy 2.0"]
    ORM --> DB[("SQLite (local) / Neon Postgres (prod)")]
```

## 3. Key Technical Decisions & Tradeoffs

### React (`shadcn/ui` + Vite) + FastAPI
- Separates UI polish and Python backend ergonomics cleanly while remaining simple to run locally and deploy.
- **First-party cookie proxying:** Vite proxies `/api/*` locally; `vercel.json` routes `/api/*` to the FastAPI Python serverless entrypoint (`api/index.py`) in production. Keeping frontend and API on one origin lets cookies stay `HttpOnly; SameSite=Lax` without third-party cookie failures in Safari/Chrome.

### Structured ProseMirror JSON Instead of Raw HTML
- Documents store validated Tiptap/ProseMirror JSON (`content_json`) alongside derived `plain_text`.
- **Why:** Prevents XSS from storing/rendering raw HTML via `dangerouslySetInnerHTML`, preserves exact rich-text structure across reloads, and makes word counts, snippets, and search trivial.
- Every incoming `content_json` payload is passed through an allowlist sanitizer (`validate_and_sanitize_doc`) restricting node types, heading levels (`1–3`), and mark types (`bold`, `italic`, `underline`, `strike`, `code`).

### In-Memory Server-Side File Conversion
- Uploaded files (≤ 5 MB) are validated (extension allowlist, size limit, ZIP magic-byte check `PK\x03\x04` for `.docx`) and parsed straight into ProseMirror JSON:
  - `.txt`: Paragraph splitter preserving soft breaks.
  - `.md`: `markdown-it-py` token walker with `html: False` (raw HTML/scripts stripped).
  - `.docx`: `python-docx` XML walker detecting heading styles, list numbering (`w:numPr`), and run formatting (`bold`, `italic`, `underline`).
- Zero uploaded binaries remain on disk, avoiding S3/storage setup and serverless ephemeral filesystem bugs.

### Optimistic Concurrency (`revision`) Over CRDTs
- Each `PATCH /api/documents/{id}` requires `expected_revision` and executes an atomic conditional SQL update (`WHERE id = :id AND revision = :expected`).
- On mismatch, the API returns `409 REVISION_CONFLICT` and the editor presents a non-destructive reload banner instead of silently overwriting a collaborator's edits.

### Seeded Demo Auth Behind a Clean Dependency Boundary
- All routes derive the caller solely from the HMAC-SHA256-signed `HttpOnly` cookie (`Depends(get_current_user)`), verified with `hmac.compare_digest`. Client-supplied user IDs are never trusted for authorization.
- Production evolution replaces only `/api/auth/login` with OAuth/SSO while keeping `acl.py` and all document/share routes unchanged.

### Accessible Scroll-Triggered Motion
- Uses GSAP `ScrollTrigger` sparingly: staggered card reveals (`once: true`) on Dashboard/Login, sticky header elevation, and a 2px Sage reading-progress hairline on the Editor.
- Zero animation runs inside the editable Tiptap canvas so typing/caret latency is unaffected.
- Everything is wrapped in `gsap.matchMedia()` under `(prefers-reduced-motion: no-preference)`, ensuring reduced-motion users immediately see content at full opacity with no transforms.

## 4. Data Model
- **`users`**: `id`, `name`, `email` (unique), `title`, `avatar_color`, `created_at`
- **`documents`**: `id`, `owner_id` (FK → `users.id`), `title`, `content_json`, `plain_text`, `revision`, `last_edited_by`, `created_at`, `updated_at`
- **`document_shares`**: composite PK (`document_id`, `user_id`), `role` (`'viewer' | 'editor'`), `created_at` (with `ON DELETE CASCADE` enabled on SQLite via `PRAGMA foreign_keys=ON` and natively on Postgres).

## 5. Error Handling & Security Posture
- Consistent JSON error shape: `{ "error": { "code", "message", "details" } }`.
- Parameterized SQLAlchemy queries (no string interpolation).
- Strict `X-Content-Type-Options: nosniff` and `Referrer-Policy` headers in `vercel.json`.
- Explicit handling of `401`, `403`, `404`, `409`, and `422` in both API responses and UI recovery states.
