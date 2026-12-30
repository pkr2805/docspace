<div align="center">

# Ajaia Docs

**A calm, collaborative rich-text document workspace built for modern teams.**

Write structured documents, import existing drafts from Word or Markdown, attach reference files, track every revision, and collaborate with clear ownership controls — all in one fast, distraction-free editor.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-docspace--bice.vercel.app-1B3B2B?style=for-the-badge&logo=vercel&logoColor=white)](https://docspace-bice.vercel.app)
[![React](https://img.shields.io/badge/React-18-5B8266?style=for-the-badge&logo=react&logoColor=white)](https://react.dev)
[![FastAPI](https://img.shields.io/badge/FastAPI-Python%203.13-1B3B2B?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-4E6E58?style=for-the-badge&logo=postgresql&logoColor=white)](https://neon.tech)
[![Tests](https://img.shields.io/badge/pytest-13%20passed-264933?style=for-the-badge&logo=pytest&logoColor=white)](#-testing)

[Live App](https://docspace-bice.vercel.app) · [API Docs](https://docspace-bice.vercel.app/api/docs) · [Product Tour](#-product-tour) · [Quick Start](#-quick-start) · [Architecture](#-architecture)

</div>

---

<p align="center">
  <img src="screenshots/03-editor.png" alt="Ajaia Docs rich-text editor showing formatted document and toolbar" width="100%" />
</p>

---

## ✨ Features

- **Distraction-Free Rich-Text Editing** — Powered by **Tiptap (ProseMirror)** with headings (`H1–H3`), Bold, Italic, Underline, Undo/Redo, and **Left / Center / Right / Justify** alignment.
- **Docs-Grade Lists & Indentation** — Visual **3-column preview cards** for bullet styles (`•`, `○`, `■`) and numbering styles (`1.`, `a.`, `A.`, `i.`, `I.`), **interactive checklists**, nested sub-bullets, and **paragraph / sub-paragraph indenting** via `Tab` / `Shift+Tab` or toolbar buttons.
- **Real-Time Collaboration Sync** — Instant WebSocket updates locally with automatic conditional polling fallback on serverless deployments. Clean editors pull remote updates seamlessly; unsaved local edits are protected by an optimistic-concurrency conflict banner (`409`).
- **Role-Based Sharing** — Invite teammates by registered email as **Editors** (*Can edit*) or **Viewers** (*View only*) with a deliberate **`Share → OK`** confirmation step, role switching, instant revocation, and copyable links.
- **Smart Document Import** — Convert **`.txt`**, **`.md`**, and **`.docx`** files (up to 5 MB) server-side into structured editable documents preserving headings, emphasis, and lists.
- **Safe File Attachments** — Upload, download, and manage supporting reference files (up to 5 MB each) right alongside any document. Executable scripts and active web files are blocked automatically.
- **Automatic Version History** — Every save records a snapshot (latest 25 revisions per document) with author, timestamp, word count, snippet preview, and one-click **Restore**.
- **Natural Green Design & Accessible Motion** — Calm off-white canvas (`#F6F7F4`), deep green typography (`#162B20`), sage accents (`#5B8266`), and subtle GSAP `ScrollTrigger` polish respecting `prefers-reduced-motion`.

---

## 📸 Product Tour

<table>
  <tr>
    <td width="50%">
      <img src="screenshots/01-login.png" alt="Sign in and account creation screen" />
      <p align="center"><sub><b>Authentication</b> — Email/password sign-in, account creation, and optional quick-try workspace accounts.</sub></p>
    </td>
    <td width="50%">
      <img src="screenshots/02-dashboard.png" alt="Workspace dashboard showing owned and shared documents" />
      <p align="center"><sub><b>Dashboard</b> — Clear separation of owned vs. shared documents, permission badges, search, and avatar stacks.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="screenshots/03-editor.png" alt="Rich-text document editor" />
      <p align="center"><sub><b>Editor</b> — Newsreader serif headings, alignment, list style cards, checklists, live sync, and autosave.</sub></p>
    </td>
    <td width="50%">
      <img src="screenshots/04-share-modal.png" alt="Document sharing modal with collaborator roles" />
      <p align="center"><sub><b>Sharing</b> — Invite by email with confirmed <code>Share → OK</code> flow, role controls, and one-click link copy.</sub></p>
    </td>
  </tr>
</table>

---

## 🚀 Try the Live Demo

Visit **[docspace-bice.vercel.app](https://docspace-bice.vercel.app)** — create your own account or sign in with one of the sample workspace accounts (shared password: `demo1234`):

| Name | Email | Role | Highlights |
| --- | --- | --- | --- |
| **Maya Chen** | `maya@ajaia.test` | Product Lead | Owns *Q1 Product Roadmap* & *Weekly Notes*; editor on *Quarterly Launch Checklist*; viewer on *Design Critique Notes* |
| **Priya Patel** | `priya@ajaia.test` | Staff Engineer | Owns *Quarterly Launch Checklist*; editor on *Q1 Product Roadmap* |
| **Liam O'Connor** | `liam@ajaia.test` | Design Lead | Owns *Design Critique Notes*; viewer on *Q1 Product Roadmap* |
| **Jordan Brooks** | `jordan@ajaia.test` | Operations | Fresh workspace ready for testing invites and permissions |

---

## 🏗 Architecture

```mermaid
flowchart LR
    Client["React + Vite + shadcn/ui + Tiptap + GSAP"] -->|"/api/* + HttpOnly Cookie"| API["FastAPI (ASGI)"]
    API --> Validation["Pydantic v2 + UTC Serialization"]
    API --> Security["Cookie Auth + Role ACL"]
    API --> Importer["In-Memory Importer (.txt / .md / .docx)"]
    API --> Sync["WebSocket Rooms / Conditional Sync"]
    API --> ORM["SQLAlchemy 2.0"]
    ORM --> DB[("SQLite (local) / Neon Postgres (prod)")]
```

### Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 18, Vite, TypeScript, Tailwind CSS, `shadcn/ui` (Radix UI), Tiptap (ProseMirror), GSAP (`ScrollTrigger`), Lucide Icons, Sonner |
| **Backend** | FastAPI (Python 3.13), Pydantic v2, SQLAlchemy 2.0, `python-docx`, `markdown-it-py`, `psycopg` |
| **Database** | Zero-config SQLite locally · Neon PostgreSQL in production |
| **Auth & Security** | Salted PBKDF2-SHA256 password hashing, HMAC-SHA256 signed `HttpOnly; SameSite=Lax` cookies, strict ProseMirror JSON allowlist sanitization |
| **Hosting** | Single-project Vercel Services (`frontend` + `backend` under one origin) |

> Read the deeper design notes in [ARCHITECTURE.md](ARCHITECTURE.md).

---

## 📂 File Import vs. Attachments

| Workflow | Where | Supported | Limits & Safety |
| --- | --- | --- | --- |
| **File Import** | Dashboard → **Import file** | `.txt`, `.md`, `.docx` → converted to editable document | Max **5 MB** · Markdown raw HTML/scripts stripped · `.docx` ZIP signature verified |
| **File Attachment** | Editor → **Paperclip icon** | Reference files stored alongside the document | Max **5 MB** · Executables, HTML & SVG blocked · Forced safe download (`attachment` + `nosniff`) |

---

## ⚡ Quick Start

<details>
<summary><b>Run locally in 2 terminals (click to expand)</b></summary>

### Prerequisites
- Python **3.11+**
- Node.js **20+** and npm

### 1. Backend (`http://127.0.0.1:8000`)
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
On first boot, SQLite initializes automatically at `backend/data/ajaia.db` with sample users and documents. Interactive API docs are available at **`http://127.0.0.1:8000/api/docs`**.

### 2. Frontend (`http://localhost:5173`)
```bash
cd frontend
npm install
npm run dev
```
Vite proxies `/api/*` (including WebSockets) straight to FastAPI on the same origin.

</details>

<details>
<summary><b>API Reference (click to expand)</b></summary>

| Group | Method & Endpoint | Description |
| --- | --- | --- |
| **Health** | `GET /api/health` | Liveness check |
| **Auth** | `POST /api/auth/register` | Create account (salted PBKDF2 hash) |
| **Auth** | `POST /api/auth/login-password` | Sign in with email & password |
| **Auth** | `POST /api/auth/login` | One-click sign-in (demo accounts only) |
| **Auth** | `POST /api/auth/logout` | Clear session cookie |
| **Auth** | `GET /api/auth/session` | Active signed-in user |
| **Documents** | `GET /api/documents` | List `{ owned, shared }` documents |
| **Documents** | `POST /api/documents` | Create a new document |
| **Documents** | `POST /api/documents/import` | Import `.txt`, `.md`, or `.docx` |
| **Documents** | `GET /api/documents/{id}` | Fetch full document & access role |
| **Documents** | `PATCH /api/documents/{id}` | Update title/content (`expected_revision` → `409` on conflict) |
| **Documents** | `DELETE /api/documents/{id}` | Delete document (owner only) |
| **Sync** | `GET /api/documents/{id}/sync` | Conditional sync check (`since_revision`) |
| **Sync** | `WS /api/documents/ws/{id}` | Live room broadcasts (local / stateful hosts) |
| **Versions** | `GET /api/documents/{id}/versions` | List latest 25 snapshots |
| **Versions** | `POST /api/documents/{id}/versions/{vid}/restore` | Restore snapshot as a new revision |
| **Attachments** | `GET / POST /api/documents/{id}/attachments` | List or upload attachment (≤ 5 MB) |
| **Attachments** | `GET /api/documents/{id}/attachments/{aid}/download` | Safe forced-download stream |
| **Attachments** | `DELETE /api/documents/{id}/attachments/{aid}` | Remove attachment (owner/editor) |
| **Sharing** | `GET / POST /api/documents/{id}/shares` | List or grant access by email / user ID |
| **Sharing** | `PATCH / DELETE /api/documents/{id}/shares/{uid}` | Change role (`viewer`/`editor`) or revoke access |

</details>

<details>
<summary><b>Deploy Your Own (Vercel + Neon) (click to expand)</b></summary>

1. Fork or push this repo to GitHub and import it into **[Vercel](https://vercel.com/new)** (reads `vercel.json` Services automatically).
2. In your Vercel project, open **Storage → Create Database → Neon** (free Postgres) and connect it to set `DATABASE_URL`.
3. Add environment variables in **Settings → Environment Variables**:
   - `SESSION_SECRET` — generate with `python -c "import secrets; print(secrets.token_urlsafe(32))"`
   - `AUTO_SEED` — `true` (optional; seeds sample accounts on first boot)
4. Trigger a **Production** redeploy. Tables initialize automatically on the first request.

</details>

---

## 🧪 Testing

```bash
# Backend integration & importer suite (isolated temp SQLite DB)
cd backend
pytest -v

# Frontend strict TypeScript check + production build
cd frontend
npm run build
```

Covers authentication (`401`), account registration & password-bypass protection (`403`/`409`), sharing by email, `owner`/`editor`/`viewer`/unshared RBAC, optimistic concurrency conflicts (`409`), version history restore, live sync, secure attachment download headers & blocked extensions, `.txt`/`.md`/`.docx` parsing, raw HTML/script stripping, and rich list/checklist persistence.

---

## 🗺 Roadmap

- [ ] Real-time multi-cursor CRDT presence (Yjs)
- [ ] Inline comments and suggestion mode
- [ ] Export to Markdown and Print-to-PDF
- [ ] Optional OAuth / SSO sign-in providers

---

<div align="center">

Built with React, `shadcn/ui`, Tiptap, FastAPI, and PostgreSQL.

</div>
