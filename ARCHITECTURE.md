# Architecture Note — Ajaia Docs

## 1. Objective & Prioritization
Built as a focused, production-minded collaborative document editor balancing **depth, reliability, and clear UX**:

- **Shipped Core & High-Value Depth:**
  - Rich-text editing with lossless structured JSON persistence (`Bold`, `Italic`, `Underline`, `H1–H3`, `Left/Center/Right/Justify`, visual bullet/number style pickers, interactive checklists, nested lists & paragraph/sub-paragraph indentation).
  - Server-side file import (`.txt`, `.md` with raw HTML stripping, `.docx` with ZIP signature validation) and secure in-DB document attachments (≤ 5 MB, executable/HTML/SVG blocked, safe `attachment` download headers).
  - Real email/password authentication (salted PBKDF2-SHA256) with reviewer-friendly sample accounts on `/login` (password bypass strictly blocked for non-demo accounts).
  - Server-enforced role-based sharing (`owner`, `editor`, `viewer`) by email with staged **`Share → OK`** confirmation.
  - Real-time collaboration sync (WebSocket room locally + graceful conditional `/sync` polling fallback on stateless serverless hosts) paired with monotonic `revision` optimistic concurrency (`409 Conflict`).
  - Automatic version history snapshots (latest 25 per document) with one-click restore.
  - Cohesive **Natural Green** design system (`#F6F7F4` off-white canvas, `#162B20`/`#1B3B2B` deep green ink, `#5B8266` sage accent) and subtle GSAP `ScrollTrigger` polish gated behind `prefers-reduced-motion`.
- **Intentionally Deferred:**
  - Multi-cursor CRDT character-level merging (Yjs/Automerge).
  - Inline commenting and suggestion mode.
  - External OAuth/SSO providers (swap-in point isolated cleanly at `/api/auth/login*`).

## 2. System Overview

```mermaid
flowchart LR
    Browser["React SPA (Vite + shadcn/ui + Tiptap + GSAP)"] -->|"/api/* + HttpOnly Cookie"| FastAPI["FastAPI Backend (Vercel Services / Uvicorn)"]
    FastAPI --> Pydantic["Pydantic v2 Validation + UTC ISO Serialization"]
    FastAPI --> ACL["Cookie Auth + Role ACL"]
    FastAPI --> Importer["In-Memory Importer (.txt/.md/.docx -> ProseMirror JSON)"]
    FastAPI --> Sync["WebSocket Rooms (local) / /sync Polling (serverless)"]
    FastAPI --> ORM["SQLAlchemy 2.0"]
    ORM --> DB[("SQLite (local) / Neon Postgres (prod)")]
```

## 3. Key Technical Decisions & Tradeoffs

### Decoupled React (`shadcn/ui` + Vite) + FastAPI via Vercel Services
- Clean separation between frontend UI polish and Python backend ergonomics.
- Deployed as **one Vercel project** (`vercel.json` `"services"` config) routing `/api/:path*` to FastAPI (`backend/`, entrypoint `app.main:app`) and everything else to Vite (`frontend/`), with SPA fallback in `frontend/vercel.json`.
- Sharing a single origin keeps `HttpOnly; SameSite=Lax` session cookies first-party — avoiding Safari/Chrome third-party cookie blocking and CORS fragility.

### Structured ProseMirror JSON Instead of Raw HTML
- Documents store allowlist-sanitized ProseMirror JSON (`content_json`) alongside derived `plain_text`.
- **Why:** Eliminates XSS from storing/rendering raw HTML via `dangerouslySetInnerHTML`, preserves exact formatting (headings, list styles, checkbox states, alignment, indentation) across reloads, and makes word counts, snippets, and search fast.
- `validate_and_sanitize_doc` strictly allowlists node types (`doc`, `paragraph`, `heading`, `bulletList`, `orderedList`, `listItem`, `taskList`, `taskItem`, `blockquote`, `hardBreak`, `horizontalRule`, `text`), heading levels (`1–3`), indent levels (`0–6`), `textAlign` (`left`, `center`, `right`, `justify`), list styles (`disc`, `circle`, `square`, `decimal`, `lower-alpha`, `upper-alpha`, `lower-roman`, `upper-roman`), and marks (`bold`, `italic`, `underline`, `strike`, `code`).

### In-Memory Import + Secure Attachments
- **Import:** `.txt`, `.md`, and `.docx` (≤ 5 MB) are validated (extension allowlist, size limit, ZIP magic bytes `PK\x03\x04` for `.docx`) and parsed straight into ProseMirror JSON. Markdown enables `html: True` strictly so the token walker can **drop** `html_block` / `html_inline` tokens rather than emitting raw HTML tags.
- **Attachments:** Supporting files (≤ 5 MB) are stored as `LargeBinary` in SQL (zero external S3/paid service dependency). Executable/web script extensions (`.exe`, `.bat`, `.sh`, `.ps1`, `.js`, `.html`, `.htm`, `.svg`) are blocked, and downloads always send `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.

### Hybrid Live Sync + Optimistic Concurrency (`revision`)
- Local FastAPI broadcasts `document_updated`, `shares_updated`, `attachments_updated`, and `document_deleted` over WebSockets (`/api/documents/ws/{id}`).
- Because stateless serverless platforms drop long-lived WebSockets, the client automatically falls back to conditional polling against `GET /api/documents/{id}/sync?since_revision=N`.
- Every `PATCH` runs an atomic conditional update (`WHERE id = :id AND revision = :expected`). Clean editors auto-pull remote updates seamlessly; dirty editors raise a non-destructive **Reload latest** conflict banner (`409 REVISION_CONFLICT`).

### UTC Timestamp Safety (SQLite + Postgres)
- SQLite strips timezone offsets on `DateTime(timezone=True)`, causing naive ISO timestamps to be parsed as local time (e.g., showing `"Saved 5h ago"` immediately in `UTC+05:30` IST).
- Fixed on both sides: Pydantic `UtcDateTime` enforces UTC serialization with a trailing `Z`, and the frontend `parseUtcDate` defensively treats naive ISO strings as UTC.

### Auth Boundary & Production Posture
- Passwords hashed with salted `pbkdf2_hmac("sha256", ..., 260_000)` using Python stdlib (`hmac.compare_digest`).
- Session cookies signed with HMAC-SHA256 (`HttpOnly`, `SameSite=Lax`, `Secure` on HTTPS/Vercel).
- One-click login (`/api/auth/login`) is restricted strictly to `is_demo=True` accounts; registered accounts always require a password (`403 PASSWORD_REQUIRED`).
- Inside the workspace, the header account menu shows only the signed-in user's profile and **Sign out** (no in-app account switcher shortcut).

### Accessible Scroll-Triggered Motion
- Uses GSAP `ScrollTrigger` sparingly: staggered card reveals (`once: true`), sticky header/toolbar elevation, and a 2px Sage reading-progress hairline on the Editor.
- Zero animation runs inside the editable Tiptap canvas so typing and caret responsiveness stay instant.
- All triggers are wrapped in `gsap.matchMedia()` under `(prefers-reduced-motion: no-preference)`.

## 4. Data Model
- **`users`**: `id`, `name`, `email` (unique), `title`, `avatar_color`, `password_hash`, `is_demo`, `created_at`
- **`documents`**: `id`, `owner_id` (FK), `title`, `content_json`, `plain_text`, `revision`, `last_edited_by`, `created_at`, `updated_at`
- **`document_shares`**: composite PK (`document_id`, `user_id`), `role` (`'viewer' | 'editor'`), `created_at`
- **`document_versions`**: `id`, `document_id` (FK), `revision`, `title`, `content_json`, `plain_text`, `created_by`, `created_at` (capped at latest 25 per doc)
- **`document_attachments`**: `id`, `document_id` (FK), `filename`, `content_type`, `size_bytes`, `data` (`LargeBinary`), `uploaded_by`, `created_at`

## 5. Deployment & Persistence Note
- Single-project **Vercel** deployment (`https://docspace-bice.vercel.app`) backed by `vercel.json` Services.
- On Vercel, if no `DATABASE_URL` / `POSTGRES_URL` is configured yet, the app safely falls back to `/tmp/ajaia.db` (ephemeral across cold starts) to avoid read-only filesystem crashes. Attaching **Neon Postgres** in Vercel Storage switches automatically to persistent PostgreSQL with zero code changes.
