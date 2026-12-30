# AI-Native Workflow Note

> _Review and personalize these points with your own reflections before submitting._

## AI Tools Used
- **Antigravity (Gemini)** for architecture planning, interactive UI prototyping (`generative_ui`), scaffolding FastAPI + React/`shadcn/ui` modules, generating edge-case test suites, and drafting documentation.

## Where AI Materially Sped Up the Build
- **Fast upfront alignment:** Iterated quickly from an initial Next.js proposal to a clean React (`shadcn/ui`) + FastAPI architecture, an interactive HTML prototype, and a locked Natural Green palette before writing production code.
- **Boilerplate & vertical slice velocity:** Scaffolded Pydantic v2 schemas, SQLAlchemy 2.0 models, `shadcn/ui` Radix wrappers, Tiptap toolbar wiring, and the `.txt`/`.md`/`.docx` parser pipeline cleanly in parallel.
- **Focused automated test generation:** Generated isolated SQLite `pytest` fixtures covering RBAC (`owner`/`editor`/`viewer`/unshared), stale revision `409` conflicts, and XSS/corrupt `.docx` importer rejections.

## What I Changed, Rejected, or Steered
- **Rejected default Next.js monolith proposal:** Explicitly switched to a decoupled **React (`shadcn/ui` + Tailwind CSS) + FastAPI** stack to match my preferred engineering architecture and surface clean OpenAPI docs.
- **Rejected Firebase Firestore for this assessment:** Although Spark is free, Firestore creates local-setup friction (service-account keys / Java emulator) and weakens SQL relational guarantees; stayed with SQLite locally + Neon Postgres in production.
- **Rejected generic blue/indigo UI palette:** Directed the design toward a calmer **Natural Green** palette (off-white `#F6F7F4`, deep green `#162B20`/`#1B3B2B`, sage `#5B8266`).
- **Scoped motion deliberately:** Requested subtle GSAP `ScrollTrigger` polish only — explicitly keeping the editable Tiptap canvas animation-free and enforcing `prefers-reduced-motion` via `gsap.matchMedia()`.
- **Avoided raw HTML persistence:** Replaced any HTML-storage shortcut with allowlisted ProseMirror JSON validation (`validate_and_sanitize_doc`) and stripped raw HTML tokens during Markdown import.

## How I Verified Correctness, UX & Reliability
- **Automated tests (`pytest`):** Verified auth enforcement (`401`), role matrix (`owner`/`editor`/`viewer`/unshared), self-share rejection (`400`), stale revision conflict (`409`), `.txt`/`.md`/`.docx` fidelity, raw `<script>` stripping, disguised non-ZIP `.docx` rejection, and file-size limits.
- **Type & build verification:** Ran `tsc --noEmit` and `vite build` on the frontend to catch type mismatches and bundle errors early.
- **Manual cross-account walkthrough:** Tested creating, formatting, refreshing, importing files, switching seeded accounts (`Maya` → `Priya` → `Jordan`), checking read-only viewer enforcement, and confirming reduced-motion behavior.
