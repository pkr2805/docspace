# Submission Inventory — Ajaia Docs

## Links
- **Live Product URL:** https://docspace-bice.vercel.app
- **GitHub Repository:** https://github.com/pkr2805/docspace
- **Walkthrough Video URL:** See `WALKTHROUGH_URL.txt`
- **Google Drive Folder:** _Paste folder link if referencing externally_

## Seeded Test Accounts
One-click sign-in on `/login` and via the top-right account switcher:
- **Maya Chen** (`maya@ajaia.test` — Product Lead)
- **Priya Patel** (`priya@ajaia.test` — Staff Engineer)
- **Liam O'Connor** (`liam@ajaia.test` — Design Lead)
- **Jordan Brooks** (`jordan@ajaia.test` — Operations)

## Files Included in This Submission
- `backend/` — FastAPI app, SQLAlchemy models, importer service, seed script, and `pytest` suite (excludes `.venv/`, `__pycache__/`, `data/`)
- `frontend/` — React + Vite + TypeScript + `shadcn/ui` + Tiptap + GSAP app (excludes `node_modules/`, `dist/`)
- `api/index.py`, `requirements.txt`, `vercel.json` — Single-project Vercel deployment wiring
- `README.md` — Local setup, supported file types, seeded accounts, tests, and deployment steps
- `ARCHITECTURE.md` — Prioritization, tradeoffs, data model, security, and concurrency notes
- `AI_WORKFLOW.md` — Practical AI workflow notes
- `SUBMISSION.md` — This inventory and status summary
- `WALKTHROUGH_URL.txt` — Link to 3–5 minute Loom/YouTube walkthrough
- `screenshots/` — _(Optional: drop 2–4 UI screenshots here before uploading)_

## Feature Status Matrix

| Area | Status | Notes |
| --- | --- | --- |
| Real auth (Sign Up / Email+Password Sign In + Demo Switcher) | Working | Salted PBKDF2-SHA256 hashing; demo bypass blocked for non-demo accounts |
| Document CRUD (create, rename, edit, save, reopen, delete) | Working | Owner-only delete; inline rename + dashboard rename dialog |
| Rich-text formatting (Bold, Italic, Underline, H1–H3, Bullet/Ordered lists, Undo/Redo) | Working | Persisted as sanitized ProseMirror JSON |
| File import (`.txt`, `.md`, `.docx`, max 5 MB) | Working | Server-side in-memory conversion into new editable document |
| File attachments (upload, list, download, delete, max 5 MB) | Working | Stored in DB, safe attachment download headers, executables/HTML/SVG blocked |
| Version history & restore | Working | Auto-snapshot per save (latest 25); restore creates new revision |
| Sharing & Access Control (`owner`, `editor`, `viewer`) by email | Working | Clear owned vs shared separation, role toggle, revoke, server-enforced ACLs |
| Live sync (WebSocket + polling fallback) | Working | Auto-pulls updates live when clean; conflict banner when dirty |
| Persistence across refresh & deploy | Working | SQLite locally; Neon Postgres via `DATABASE_URL` in prod |
| Scroll-triggered motion (GSAP `ScrollTrigger`) | Working | Strictly gated behind `prefers-reduced-motion` |
| Automated tests (`pytest`) | Working | Auth, sharing, sync, versions, attachments, and importer suites |
| Multi-cursor CRDT character merging & inline comments | Out of Scope | Intentionally deferred to keep 4–6h scope sharp |

## What I Would Build Next (2–4 Hours)
1. Export documents to Markdown and Print-to-PDF.
2. Version-history snapshots with one-click restore.
3. Playwright E2E smoke test covering full multi-account sharing flow.
4. OAuth / SSO authentication replacing the demo account switcher.
