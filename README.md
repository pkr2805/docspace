# Ajaia Docs

A lightweight, calm, collaborative document editor built for internal teams using **React + `shadcn/ui` + Tailwind CSS + Tiptap** on the frontend and **FastAPI + SQLAlchemy** on the backend.

## Live Demo
- **Production URL:** https://docspace-bice.vercel.app
- **API Health Check:** https://docspace-bice.vercel.app/api/health
- **API OpenAPI Docs:** https://docspace-bice.vercel.app/api/docs (or `http://localhost:8000/docs` locally)

## Key Features
- **Document Creation & Editing:** Create, rename, edit, autosave (debounced + `Ctrl/Cmd+S`), reopen, and delete (owner only) documents.
- **Rich-Text Formatting (Tiptap / ProseMirror JSON):** Bold, Italic, Underline, Headings (`H1`–`H3`) / Normal text, Bullet Lists, Numbered Lists, Undo/Redo.
- **File Upload / Import:** Drag-and-drop or browse **`.txt`**, **`.md`**, and **`.docx`** files (**max 5 MB**) to convert them server-side into new editable documents preserving structure and emphasis. Unsupported types, empty files, oversized files, and corrupted `.docx` archives are rejected with clear error messages.
- **Authentication (Real + Reviewer-Friendly):** Create accounts with email & password (salted PBKDF2-SHA256 hashing via stdlib `hashlib`), sign in with email/password, **or** use one-click demo reviewer accounts (demo password: `demo1234`, protected so non-demo accounts always require a password).
- **Sharing & Access Control:** Share by **registered email** or quick-add chips; clear **Owned by me** vs **Shared with me** separation; server-enforced `owner`, `editor` (*Can edit*), and `viewer` (*View only*) permissions.
- **Live Collaboration Sync:** Real-time WebSocket broadcasts locally (`/api/documents/ws/{id}`) with automatic conditional polling fallback (`/api/documents/{id}/sync`) on stateless serverless hosts. Clean editors auto-pull remote revisions live; dirty editors trigger a safe conflict banner.
- **Version History:** Automatic snapshots saved on every revision (capped at 25 per doc) with preview snippets and one-click **Restore**.
- **File Attachments:** Upload, list, safely download (`Content-Disposition: attachment` + `X-Content-Type-Options: nosniff`), and delete supporting files up to 5 MB inside each document (executable/HTML/SVG files blocked).
- **Optimistic Concurrency:** Monotonic `revision` checks prevent silent lost updates (`409 Conflict` prompts a safe reload banner).
- **Accessible Scroll Motion:** Subtle GSAP `ScrollTrigger` reveals, reading-progress hairline, and sticky header elevation — strictly respecting `prefers-reduced-motion` via `gsap.matchMedia()`.
- **Persistence:** SQLite locally (zero setup) and PostgreSQL (Neon) in production using the same SQLAlchemy 2.0 models.

## Supported File Upload Types
| Format | Behavior | Limit |
| --- | --- | --- |
| `.txt` | Converted into paragraphs preserving line breaks | 5 MB |
| `.md` | Parsed via `markdown-it-py` (headings, bold/italic, lists; raw HTML stripped) | 5 MB |
| `.docx` | Verified ZIP magic bytes + parsed via `python-docx` (headings, bold/italic/underline, lists) | 5 MB |

Binary attachments and other file types (e.g., `.pdf`, `.exe`) are intentionally rejected and clearly communicated in the UI.

## Seeded Test Accounts
One-click sign-in is available on `/login` and via the top-right account switcher:

| Name | Email | Role | Pre-seeded state |
| --- | --- | --- | --- |
| **Maya Chen** *(recommended start)* | `maya@ajaia.test` | Product Lead | Owns *Q1 Product Roadmap* & *Personal Scratchpad*; `editor` on *API Migration Checklist*; `viewer` on *Design Critique Notes* |
| **Priya Patel** | `priya@ajaia.test` | Staff Engineer | Owns *API Migration Checklist*; `editor` on *Q1 Product Roadmap* |
| **Liam O'Connor** | `liam@ajaia.test` | Design Lead | Owns *Design Critique Notes*; `viewer` on *Q1 Product Roadmap* |
| **Jordan Brooks** | `jordan@ajaia.test` | Operations | Unshared on initial docs (great for testing `403` and fresh sharing) |

## Local Setup & Run Instructions

### Prerequisites
- Python **3.11+** (verified on Python 3.13.5)
- Node.js **20+** and npm (verified on Node 24.14.0)

### 1. Start the FastAPI Backend (`http://127.0.0.1:8000`)
```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
On first boot, the backend automatically creates `./data/ajaia.db` and seeds the 4 accounts and 4 sample documents. You can also run the idempotent seed manually with:
```bash
python -m app.seed
```

### 2. Start the React Frontend (`http://localhost:5173`)
In a second terminal:
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api/*` requests to `http://127.0.0.1:8000`, so cookies remain first-party with zero CORS configuration.

### 3. Run Automated Tests & Build Checks
Backend integration + importer tests (isolated temporary SQLite DB):
```bash
cd backend
pytest -v
```
Frontend TypeScript + production bundle check:
```bash
cd frontend
npm run build
```

## Deployment (Vercel + Neon Free Tier)
This repo includes `vercel.json`, `requirements.txt`, and `api/index.py` so **one Vercel project** hosts both the React SPA (`frontend/dist`) and FastAPI backend (`/api/*` Python serverless function):
1. Push this repository to GitHub and import it into **Vercel**.
2. In Vercel **Storage**, attach a free **Neon Postgres** database (automatically sets `DATABASE_URL` / `POSTGRES_URL`).
3. Add environment variable `SESSION_SECRET` (generate with `python -c "import secrets; print(secrets.token_urlsafe(32))"`).
4. Optional: keep `AUTO_SEED=true` so the first request automatically initializes tables and seeded accounts/docs.
5. Deploy.

> **Fallback:** If you ever prefer hosting FastAPI separately on Render, deploy `backend/` with `uvicorn app.main:app --host 0.0.0.0 --port $PORT` and point `/api/*` rewrites in `vercel.json` to that URL.

## Known Limitations & What's Next (2–4 Hours)
- **Working:** Real email/password registration & login + one-click demo reviewer accounts, full CRUD, rich-text formatting & persistence, `.txt`/`.md`/`.docx` import, server-enforced `owner`/`editor`/`viewer` sharing by email, live WebSocket + polling sync, optimistic concurrency (`409`), version history snapshots & restore, secure document attachments (up to 5 MB), automated backend test suite, reduced-motion-safe scroll triggers.
- **Intentionally Deferred:** Multi-cursor CRDT character merging (Google Docs-style simultaneous cursor presence), inline comments/suggestions, and external OAuth/SSO providers.
- **Next 2–4 Hours:**
  1. Export to Markdown & Print-to-PDF.
  2. Lightweight document version snapshots (restore previous `revision`).
  3. Frontend `vitest` / Playwright E2E smoke test covering sign-in → format → share → switch account.
  4. Production auth (OAuth / passkeys) replacing the seeded demo switcher.
