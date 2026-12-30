from __future__ import annotations

from fastapi.testclient import TestClient


def _login(client: TestClient, user_id: str) -> None:
    res = client.post("/api/auth/login", json={"user_id": user_id})
    assert res.status_code == 200


def test_requires_authentication_for_documents(client: TestClient) -> None:
    res = client.get("/api/documents")
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "UNAUTHORIZED"


def test_register_password_login_and_demo_bypass_protection(client: TestClient) -> None:
    # Register a real account
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Alex Rivera",
            "email": "alex@example.com",
            "password": "secret-password-123",
            "title": "Engineer",
        },
    )
    assert reg.status_code == 201
    alex = reg.json()
    assert alex["is_demo"] is False
    assert alex["email"] == "alex@example.com"

    # Duplicate email rejected
    dup = client.post(
        "/api/auth/register",
        json={
            "name": "Alex Clone",
            "email": "ALEX@example.com",
            "password": "another-password",
        },
    )
    assert dup.status_code == 409
    assert dup.json()["error"]["code"] == "EMAIL_EXISTS"

    # Demo one-click login must reject non-demo accounts
    bypass = client.post("/api/auth/login", json={"user_id": alex["id"]})
    assert bypass.status_code == 403
    assert bypass.json()["error"]["code"] == "PASSWORD_REQUIRED"

    # Wrong password rejected
    bad_pw = client.post(
        "/api/auth/login-password",
        json={"email": "alex@example.com", "password": "wrong-password"},
    )
    assert bad_pw.status_code == 401

    # Valid password succeeds
    ok_pw = client.post(
        "/api/auth/login-password",
        json={"email": "alex@example.com", "password": "secret-password-123"},
    )
    assert ok_pw.status_code == 200

    # Share by email from Maya to Alex
    _login(client, "user-maya")
    doc_id = client.post("/api/documents", json={"title": "Shared With Alex"}).json()["id"]
    share = client.post(
        f"/api/documents/{doc_id}/shares",
        json={"email": "alex@example.com", "role": "editor"},
    )
    assert share.status_code == 201
    assert any(s["user"]["email"] == "alex@example.com" for s in share.json()["shares"])


def test_owner_editor_viewer_and_unshared_permissions(client: TestClient) -> None:
    _login(client, "user-maya")
    create_res = client.post("/api/documents", json={"title": "Team Spec"})
    assert create_res.status_code == 201
    doc = create_res.json()
    doc_id = doc["id"]
    assert doc["revision"] == 1
    assert doc["access_role"] == "owner"

    # Self-share rejected
    self_share = client.post(
        f"/api/documents/{doc_id}/shares",
        json={"user_id": "user-maya", "role": "editor"},
    )
    assert self_share.status_code == 400
    assert self_share.json()["error"]["code"] == "SELF_SHARE"

    # Unshared user (Jordan) cannot read or edit
    _login(client, "user-jordan")
    assert client.get(f"/api/documents/{doc_id}").status_code == 403
    assert (
        client.patch(
            f"/api/documents/{doc_id}",
            json={"title": "Hijacked", "expected_revision": 1},
        ).status_code
        == 403
    )

    # Maya shares with Priya as viewer
    _login(client, "user-maya")
    share_res = client.post(
        f"/api/documents/{doc_id}/shares",
        json={"user_id": "user-priya", "role": "viewer"},
    )
    assert share_res.status_code == 201

    # Priya can read, cannot edit/share/delete
    _login(client, "user-priya")
    listing = client.get("/api/documents").json()
    assert any(d["id"] == doc_id and d["access_role"] == "viewer" for d in listing["shared"])
    assert (
        client.patch(
            f"/api/documents/{doc_id}",
            json={"title": "No Edit", "expected_revision": 1},
        ).status_code
        == 403
    )
    assert client.delete(f"/api/documents/{doc_id}").status_code == 403

    # Maya upgrades Priya to editor
    _login(client, "user-maya")
    assert (
        client.patch(
            f"/api/documents/{doc_id}/shares/user-priya",
            json={"role": "editor"},
        ).status_code
        == 200
    )

    # Priya edits -> revision 2; stale revision returns 409
    _login(client, "user-priya")
    edit_res = client.patch(
        f"/api/documents/{doc_id}",
        json={"title": "Team Spec v2", "expected_revision": 1},
    )
    assert edit_res.status_code == 200
    assert edit_res.json()["revision"] == 2

    conflict_res = client.patch(
        f"/api/documents/{doc_id}",
        json={"title": "Stale Overwrite", "expected_revision": 1},
    )
    assert conflict_res.status_code == 409
    assert conflict_res.json()["error"]["code"] == "REVISION_CONFLICT"

    # Editor still cannot delete or manage shares
    assert client.delete(f"/api/documents/{doc_id}").status_code == 403
    assert (
        client.post(
            f"/api/documents/{doc_id}/shares",
            json={"user_id": "user-jordan", "role": "viewer"},
        ).status_code
        == 403
    )

    # Maya revokes Priya and deletes document
    _login(client, "user-maya")
    assert client.delete(f"/api/documents/{doc_id}/shares/user-priya").status_code == 200

    _login(client, "user-priya")
    assert client.get(f"/api/documents/{doc_id}").status_code == 403

    _login(client, "user-maya")
    assert client.delete(f"/api/documents/{doc_id}").status_code == 204
    assert client.get(f"/api/documents/{doc_id}").status_code == 404


def test_version_history_restore_and_live_sync(client: TestClient) -> None:
    _login(client, "user-maya")
    doc = client.post("/api/documents", json={"title": "Draft v1"}).json()
    doc_id = doc["id"]

    # Sync with matching revision -> changed=False
    sync_same = client.get(f"/api/documents/{doc_id}/sync?since_revision=1")
    assert sync_same.status_code == 200
    assert sync_same.json()["changed"] is False

    # Edit to v2
    updated = client.patch(
        f"/api/documents/{doc_id}",
        json={"title": "Draft v2", "expected_revision": 1},
    ).json()
    assert updated["revision"] == 2

    # Sync from old revision -> changed=True with full doc
    sync_stale = client.get(f"/api/documents/{doc_id}/sync?since_revision=1")
    assert sync_stale.status_code == 200
    assert sync_stale.json()["changed"] is True
    assert sync_stale.json()["document"]["title"] == "Draft v2"

    # List versions & restore v1 -> bumps to revision 3
    versions = client.get(f"/api/documents/{doc_id}/versions").json()
    assert len(versions) >= 2
    v1 = next(v for v in versions if v["revision"] == 1)
    restored = client.post(f"/api/documents/{doc_id}/versions/{v1['id']}/restore")
    assert restored.status_code == 200
    assert restored.json()["revision"] == 3
    assert restored.json()["title"] == "Draft v1"


def test_attachments_upload_download_headers_and_acl(client: TestClient) -> None:
    _login(client, "user-maya")
    doc_id = client.post("/api/documents", json={"title": "Spec With Assets"}).json()["id"]

    # Block dangerous HTML attachment
    blocked = client.post(
        f"/api/documents/{doc_id}/attachments",
        files={"file": ("evil.html", b"<script>alert(1)</script>", "text/html")},
    )
    assert blocked.status_code == 400
    assert blocked.json()["error"]["code"] == "BLOCKED_FILE_TYPE"

    # Upload valid attachment
    up = client.post(
        f"/api/documents/{doc_id}/attachments",
        files={"file": ("budget.csv", b"item,cost\nhosting,0\n", "text/csv")},
    )
    assert up.status_code == 201
    att_id = up.json()["id"]

    # Download has safe attachment headers
    dl = client.get(f"/api/documents/{doc_id}/attachments/{att_id}/download")
    assert dl.status_code == 200
    assert "attachment;" in dl.headers["content-disposition"]
    assert dl.headers["x-content-type-options"] == "nosniff"
    assert b"hosting,0" in dl.content

    # Share as viewer -> can download, cannot upload or delete
    client.post(
        f"/api/documents/{doc_id}/shares",
        json={"user_id": "user-liam", "role": "viewer"},
    )
    _login(client, "user-liam")
    assert client.get(f"/api/documents/{doc_id}/attachments").status_code == 200
    assert client.get(f"/api/documents/{doc_id}/attachments/{att_id}/download").status_code == 200
    assert (
        client.post(
            f"/api/documents/{doc_id}/attachments",
            files={"file": ("no.txt", b"nope", "text/plain")},
        ).status_code
        == 403
    )
    assert client.delete(f"/api/documents/{doc_id}/attachments/{att_id}").status_code == 403

    # Owner deletes attachment
    _login(client, "user-maya")
    assert client.delete(f"/api/documents/{doc_id}/attachments/{att_id}").status_code == 204


def test_import_endpoint_end_to_end(client: TestClient) -> None:
    _login(client, "user-maya")
    res = client.post(
        "/api/documents/import",
        files={"file": ("notes.md", b"# Imported Heading\n\nHello **world**", "text/markdown")},
    )
    assert res.status_code == 201
    doc = res.json()
    assert doc["title"] == "notes"
    assert doc["access_role"] == "owner"
    assert "Hello world" in doc["plain_text"]

    bad = client.post(
        "/api/documents/import",
        files={"file": ("bad.exe", b"nope", "application/octet-stream")},
    )
    assert bad.status_code == 400
    assert bad.json()["error"]["code"] == "UNSUPPORTED_FILE_TYPE"


def test_empty_title_rejected(client: TestClient) -> None:
    _login(client, "user-maya")
    res = client.post("/api/documents", json={"title": "   "})
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "VALIDATION_ERROR"


def test_rich_list_styles_and_task_lists_persist(client: TestClient) -> None:
    _login(client, "user-maya")
    content = {
        "type": "doc",
        "content": [
            {
                "type": "bulletList",
                "attrs": {"listStyle": "square"},
                "content": [
                    {
                        "type": "listItem",
                        "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Square item"}]}],
                    }
                ],
            },
            {
                "type": "orderedList",
                "attrs": {"start": 1, "listStyle": "upper-roman"},
                "content": [
                    {
                        "type": "listItem",
                        "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Roman item"}]}],
                    }
                ],
            },
            {
                "type": "taskList",
                "content": [
                    {
                        "type": "taskItem",
                        "attrs": {"checked": True},
                        "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Done task"}]}],
                    }
                ],
            },
        ],
    }
    res = client.post("/api/documents", json={"title": "Rich Lists", "content_json": content})
    assert res.status_code == 201
    saved = res.json()["content_json"]["content"]
    assert saved[0]["attrs"]["listStyle"] == "square"
    assert saved[1]["attrs"]["listStyle"] == "upper-roman"
    assert saved[2]["type"] == "taskList"
    assert saved[2]["content"][0]["attrs"]["checked"] is True

