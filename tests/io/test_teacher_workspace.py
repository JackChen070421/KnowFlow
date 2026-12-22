"""Synthetic-only workspace regression checks."""

import json
import threading
from http.client import HTTPConnection

import pytest
from jsonschema import validate
from test_finals import batch as batch  # noqa: F401

from knowflow.contracts import repo_root
from knowflow.io import finals
from knowflow.web import server
from knowflow.web.auth import COOKIE_NAME, Account, AuthStore
from knowflow.web.companion import Journal
from knowflow.web.teacher_workspace import Workspace


@pytest.fixture
def workspace(batch, tmp_path):
    data = finals.build(batch[0])
    auth = AuthStore(tmp_path / "users.json", "D01")
    journal = Journal(tmp_path / "book.db")
    return Workspace(data, auth, journal), auth, journal


def test_private_behavior(workspace):
    ws, auth, book = workspace
    a = Account("D01", "student", "D01", "test")

    def send(p=None):
        return book.handle(a, p)[0]

    def summary():
        return ws.profile("D01", "formal", 7)["behavior"]

    rev = send()["revision"]
    send(
        dict(
            viewer="D01",
            op="append",
            revision=rev,
            topic="C-005",
            kind="ask",
            parent="",
            question="private123",
            answer="secret123",
        )
    )
    digest = summary()
    validate(
        digest,
        json.loads((repo_root() / "schemas/finals/teacher.schema.json").read_bytes())["$defs"][
            "behavior"
        ],
    )
    assert digest["topics"] == [dict(topic="C-005", counts={"ask": 1})]
    assert "private123" not in str(ws.profile("D01", "formal", 7))
    send(dict(viewer="D01", op="clear", revision=send()["revision"]))
    assert not summary()["topics"]


def test_role_and_scope(workspace, tmp_path, monkeypatch):
    ws, auth, book = workspace
    from knowflow.web import teacher_workspace

    monkeypatch.setattr(teacher_workspace, "repo_root", lambda: tmp_path)
    raw = tmp_path / "data/raw/finals-public"
    raw.mkdir(parents=True)
    (raw / "sample.pdf").write_bytes(b"%PDF-test")
    (tmp_path / "private.pdf").write_bytes(b"private")
    ws.data["materials"].extend(
        [
            dict(material_id="B90", kind="textbook", source="sample.pdf"),
            dict(material_id="B91", kind="textbook", source="../../private.pdf"),
            dict(material_id="B92", kind="textbook", source="missing.pdf"),
            dict(material_id="C90", kind="card", source="sample.pdf"),
        ]
    )
    monkeypatch.setattr(server, "Journal", lambda _: book)
    app = server.create_server(tmp_path, ws.data, 0, auth=auth, finals=True)
    thread = threading.Thread(target=app.serve_forever, daemon=True)
    thread.start()

    def request(name, endpoint="bootstrap", payload=None, *, teacher=True):
        token = auth.new_session(
            Account(
                name,
                "student" if name == "D01" else "teacher",
                "D01" if name == "D01" else None,
                "demo",
            )
        )
        client = HTTPConnection("127.0.0.1", app.server_port, timeout=5)
        headers = {
            "Cookie": f"{COOKIE_NAME}={token}",
            "X-KnowFlow-Teacher": "1",
            "Content-Type": "application/json",
        }
        path = "/api/finals" + (("/teacher/" if teacher else "/") + endpoint if endpoint else "")
        client.request(
            "POST" if payload is not None else "GET",
            path,
            json.dumps(payload) if payload is not None else None,
            headers,
        )
        res = client.getresponse()
        value = (
            res.read()
            if res.getheader("Content-Type") == "application/pdf"
            else json.loads(res.read())
        )
        client.close()
        return res.status, value

    try:
        assert request("D01")[0] == 403
        assert request("D01", "books/B90")[0] == 403
        assert request("other", "books/B90")[0] == 403
        assert request("teacher", "books/B90") == (200, b"%PDF-test")
        assert request("teacher", "books/B91")[0] == 404
        assert request("teacher", "books/../sample.pdf")[0] == 404
        page = request("D01", "")[1]
        books = page["star_progress"]["books"]
        validate(books, teacher_workspace.REQUEST.schema["$defs"]["books"])
        assert books == ["B90"] and "sample.pdf" not in str(page)
        for name in ("D01", "teacher"):
            assert request(name, "books/B90", teacher=False) == (200, b"%PDF-test")
        assert request("other", "books/B90", teacher=False)[0] == 403
        for mid in ("B91", "B92", "C90", "../sample.pdf"):
            assert request("D01", "books/" + mid, teacher=False)[0] == 404
        (raw / "sample.pdf").unlink()
        assert request("D01", "books/B90", teacher=False)[0] == 404
        assert request("D01", "")[1]["star_progress"]["books"] == []
        assert request("teacher", "groups", {})[0] == 200
        assert request("other")[0] == 403
        status, bootstrap = request("teacher")
        assert status == 200 and "process_raw" not in str(bootstrap)
        assert request("teacher", "bad/student", {"student": "D01"})[0] == 403
        assert request("teacher", "student", {"student": "missing"})[0] == 403
        assert request("teacher", "student", {"student": "D01", "stage": "first"})[0] == 200
        assert (
            request(
                "teacher", "evidence", {"student": "D01", "record": "FS0001", "stage": "formal"}
            )[0]
            == 404
        )
        assert (
            request(
                "teacher", "evidence", {"student": "D01", "record": "FS0001", "stage": "combined"}
            )[0]
            == 200
        )
        assert request("teacher", "ask", {"question": "同分异因", "days": 999})[0] == 400
        auth._users["teacher"]["teacher_classes"] = []
        assert request("teacher", "")[0] == 403
        assert request("teacher")[0] == 403
    finally:
        app.shutdown()
        app.server_close()
        thread.join()
