"""Synthetic sessions only. Exercise real HTTP guards and SQLite persistence."""

import json
import threading
from http.client import HTTPConnection

import pytest

from knowflow.web import companion, server
from knowflow.web.auth import COOKIE_NAME, Account, AuthStore


def test_private_tree_and_revision(tmp_path):
    path = tmp_path / "book.sqlite3"
    j = companion.Journal(path)
    a = Account("a", "student", "A", "Test")
    b = Account("b", "student", "B", "Other")
    item = dict(
        op="append",
        viewer="A",
        revision="",
        topic="C-026",
        kind="ask",
        question="符号？",
        answer="看除数",
        parent="",
    )
    root, status = j.handle(a, item)
    assert status == 200 and j.handle(a, item)[1] == 409
    assert j.handle(b, item)[1] == 403 and not j.handle(b)[0]["events"]
    with pytest.raises(ValueError):
        j.handle(b, dict(item, viewer="B", parent=root["active"]))
    branch, _ = j.handle(
        a, dict(item, revision=root["revision"], parent=root["active"], kind="hint")
    )
    saved, _ = companion.Journal(path).handle(a)
    assert saved == branch and saved["events"][1]["parent"] == root["active"]
    switched, _ = j.handle(
        a, dict(op="focus", parent=root["active"], viewer="A", revision=saved["revision"])
    )
    assert switched["active"] == root["active"]
    with pytest.raises(ValueError):
        j.handle(a, dict(item, revision=switched["revision"], question="sk-syntheticKey123"))
    cleared, _ = j.handle(a, dict(op="clear", viewer="A", revision=switched["revision"]))
    assert not cleared["events"] and not cleared["active"]
    assert j.handle(a, item)[1] == 409


def test_model_boundary(monkeypatch):
    seen = []

    def complete(self, system, user):
        seen.append(system + user)
        return "用数轴试一试"

    monkeypatch.setattr(companion.OpenAICompatClient, "complete", complete)
    p = dict(
        topic="C-017",
        style="举例",
        intent="why",
        provider="qwen",
        model="qwen-plus",
        key="sample-secret",
        question="private-text",
        viewer="private-user",
    )
    assert companion.explain(p)[1] == 200
    assert "不等式的基本性质" in seen[0]
    assert all(s not in seen[0] for s in ("sample-secret", "private-text", "private-user"))
    for field in ("topic", "style", "intent", "provider"):
        with pytest.raises(ValueError):
            companion.explain({**p, field: "unknown"})
    assert len(seen) == 1


@pytest.mark.parametrize("batch", ["finals-public", "finals-eval"])
def test_http_scope(tmp_path, monkeypatch, batch):
    monkeypatch.setattr(server, "repo_root", lambda: tmp_path)
    auth = AuthStore(tmp_path / "users.json", "A")
    app = server.create_server(tmp_path, {"dataset_id": batch}, 0, auth=auth, finals=True)
    worker = threading.Thread(target=app.serve_forever, daemon=True)
    worker.start()

    def request(role, header=True, method="GET"):
        headers = {"Content-Type": "application/json"}
        if role:
            token = auth.new_session(
                Account(role, role, "A" if role == "student" else None, "Test")
            )
            headers["Cookie"] = f"{COOKIE_NAME}={token}"
        if header:
            headers["X-KnowFlow-Companion"] = "1"
            headers["X-KnowFlow-Viewer"] = "A"
        conn = HTTPConnection("127.0.0.1", app.server_port, timeout=5)
        try:
            conn.request(
                method,
                "/api/finals/companion",
                json.dumps(dict(viewer="A", op="style", revision="", style="举例"))
                if method == "POST"
                else None,
                headers,
            )
            res = conn.getresponse()
            return res.status, json.loads(res.read())
        finally:
            conn.close()

    try:
        assert request(None)[0] == 401
        assert request("student", False, "POST")[0] == 403
        assert request("teacher")[0] == 403
        assert request("teacher", method="POST")[0] == 403
        assert request("student", method="POST")[0] == (200 if batch == "finals-public" else 403)
        if batch == "finals-public":
            assert request("student")[1]["style"] == "举例"
        else:
            assert request("student")[0] == 403
    finally:
        app.shutdown()
        app.server_close()
        worker.join(3)
