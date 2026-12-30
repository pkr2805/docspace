# AI-Native Workflow Note

> _This reflects the actual engineering workflow and decisions made during this build. Review and adjust any phrasing so it reads naturally in your own voice._

## AI Tools Used
- **Antigravity (Gemini)** for architecture planning, interactive UI prototyping (`generative_ui`), full-stack scaffolding (React + `shadcn/ui` + FastAPI), debugging deployment issues, automated test authoring, and documentation drafting.

## Where AI Materially Sped Up the Build
- **Rapid exploration & visual alignment:** Compared tech stacks, hosting options, and modern palettes via interactive HTML prototypes before committing to implementation.
- **Parallel full-stack execution:** Built FastAPI routers, Pydantic v2 schemas, SQLAlchemy 2.0 models, `.txt`/`.md`/`.docx` importer, `shadcn/ui` primitives, Tiptap rich-text extensions (custom list styles, checklists, paragraph indent, text alignment), and `pytest` suites quickly with consistent types.
- **Targeted debugging:** Diagnosed Vercel's `services` multi-project deployment requirement, serverless read-only SQLite `500` crash, and the IST `+5:30` naive-UTC timestamp display bug within minutes.

## What I Changed, Rejected, or Caught Through Review
1. **Rejected the default Next.js monolith proposal:** Chose a decoupled **React (`shadcn/ui` + Tailwind CSS) + FastAPI** architecture instead, wired into a single Vercel deployment via Vercel Services.
2. **Rejected Firebase Firestore for local dev friction:** Even though Spark is free, Firestore requires service-account credentials or a Java emulator locally. SQLAlchemy lets reviewers run offline SQLite + `pytest` immediately while deploying seamlessly to Neon Postgres.
3. **Rejected generic UI colors & technical copy leakage:** Replaced default indigo/blue accents with a calm **Natural Green** palette (`#F6F7F4`, `#162B20`, `#1B3B2B`, `#5B8266`), and removed engineering jargon (FastAPI, SQL, WebSockets, PBKDF2, ACLs) from user-facing UI screens so the app reads like a real product.
4. **Fixed Share modal UX:** Caught that clicking Quick Add sent shares immediately (leaving the `Share` button disabled). Changed it to a deliberate **select/type → `Share` → `OK`** confirmation flow.
5. **Removed the in-app account switcher:** After seeing it live inside the editor header, decided an in-app user switcher feels like a demo shortcut; replaced it with a production-style **profile + `Sign out`** menu (keeping quick sample buttons only on `/login` for reviewers).
6. **Upgraded list picker & paragraph indentation:** Caught wrapping text in the numbering dropdown (`1. 2. / 3.`), redesigned it into crisp **3-column mini preview cards**, and extended indentation (`Tab`/`Shift+Tab` + toolbar icons) to normal paragraphs and headings for `para → sub-para` structures.
7. **Caught Markdown raw HTML escaping:** Automated tests revealed `markdown-it-py` with `html: False` rendered `<script>alert('xss')</script>` as literal paragraph text rather than dropping it. Enabled HTML tokenization strictly so the AST walker discards `html_block`/`html_inline` tokens completely.
8. **Caught the UTC timezone bug (`Saved 5h ago`):** Noticed a document edited one minute prior showed `Saved 5h ago` in IST (`UTC+05:30`). Fixed both backend serialization (`UtcDateTime` with trailing `Z`) and frontend parsing (`parseUtcDate`).
9. **Fixed Vercel's `500 FUNCTION_INVOCATION_FAILED`:** Root-caused to SQLite attempting to write `./data/ajaia.db` on Vercel's read-only filesystem when Postgres wasn't attached yet; added safe `/tmp/ajaia.db` fallback + lazy DB initialization.

## How I Verified Correctness, UX & Reliability
- **Automated backend suite (`pytest`):** **13/13 tests passing** covering auth (`401`), registration + duplicate email (`409`), password-bypass blocking on non-demo accounts (`403`), sharing by email, `owner`/`editor`/`viewer`/unshared RBAC, optimistic locking (`409`), version history restore, live sync endpoint, secure attachment headers/blocklist, `.txt`/`.md`/`.docx` parsing, raw HTML stripping, rich list styles, and checklists.
- **Type & bundle checks:** Verified `tsc -b && vite build` passes cleanly after every change.
- **Live deployment testing:** Tested `https://docspace-bice.vercel.app` end to end (health check, user list, account creation, `.docx` import, formatting, sharing, list nesting, alignment, and autosave timestamps).
- **Accessibility:** Verified GSAP `ScrollTrigger` animations respect `prefers-reduced-motion` via `gsap.matchMedia()`, with zero motion inside the editable Tiptap canvas.
