# 3–5 Minute Walkthrough Video Script

Use **Loom** (https://www.loom.com) or **OBS + unlisted YouTube** and record your screen on **https://docspace-bice.vercel.app** while speaking naturally in your own words.

---

### 0:00 – 0:40 · Intro & Login
- Open **https://docspace-bice.vercel.app/login**.
- Say: *"Hi, this is DocSpace / Ajaia Docs — a lightweight collaborative document editor built with React, `shadcn/ui`, Tiptap, and FastAPI. Users can register a real account with email and password, or use these quick sample accounts to test sharing flows immediately."*
- Click **Maya Chen**.

### 0:40 – 1:15 · Dashboard (Owned vs Shared)
- Show the **All / Owned by me / Shared with me** tabs and title search.
- Point out the clear visual distinction between `Owned`, `Shared · Can edit`, and `Shared · View only` badges, collaborator avatar stacks, and attachment count.

### 1:15 – 2:15 · Create, Format & Persist
- Click **New document**, type **`Team Sync Notes`**, press **Enter**.
- Apply **Heading 1**, **Bold / Italic / Underline**, **Align Center / Justify**, **Bullet style preview cards (`• / ○ / ■`)**, **Tab** to create a nested sub-bullet, and a **Checklist** item.
- Point out **`Saved just now`** in the header, then **hard-refresh (`Ctrl+R`)** to prove formatting, alignment, indentation, and title persist.

### 2:15 – 2:55 · File Import & Attachments
- Go back to the dashboard, click **Import file**, mention supported types (`.txt`, `.md`, `.docx`, max 5 MB), import a `.md` or `.docx` draft, and show it opens cleanly as an editable document.
- *(Optional)* Quickly show trying an unsupported file like `.pdf` to demonstrate the clear validation error.
- Open the **Paperclip (Attachments)** icon and **History** icon briefly to show snapshots + safe attachments.

### 2:55 – 3:45 · Sharing & Permissions
- Click **Share**, click `+ Priya` (or type a registered email), pick **Can view**, click **Share** → **OK** to confirm.
- Sign out via the top-right profile menu (note how we kept the header production-clean without an in-app account switcher shortcut), sign in as **Priya Patel**.
- Open the shared doc → show the **View only** banner and disabled toolbar.
- Mention briefly that switching her to **Can edit** grants editing and revoking removes access server-side (`403`).

### 3:45 – 4:30 · Architecture Tradeoffs & AI Workflow
- Mention 3 crisp engineering highlights:
  1. **ProseMirror JSON** (not raw HTML) with backend allowlist sanitization + stripping raw `<script>` tags on Markdown import.
  2. **Hybrid live sync** (WebSocket locally, conditional `/sync` polling fallback on serverless) + optimistic concurrency (`revision` + `409 Conflict`).
  3. **Practical AI workflow:** used Antigravity to move fast on scaffolding, prototypes, and tests — while personally steering the stack (React + FastAPI), Natural Green theme, removing tech jargon from UI, catching the **IST 5.5h naive-UTC bug**, fixing **Share → OK** confirmation, and resolving Vercel's read-only SQLite 500.
- Close with what you'd build next (Neon Postgres production persistence if not attached yet, real-time CRDT cursors, commenting/suggestions, and OAuth/SSO).

---

*Once uploaded, paste your unlisted Loom/YouTube URL into [WALKTHROUGH_URL.txt](WALKTHROUGH_URL.txt).*
