"""Synthetic four-node web projections and same-name accounts in two batches."""

import json
import threading
from http.client import HTTPConnection

import pytest
from test_finals import batch as batch  # noqa: F401

from knowflow.io import finals
from knowflow.web import evaluation
from knowflow.web.auth import AuthStore
from knowflow.web.server import create_server


@pytest.fixture
def datasets(batch, monkeypatch):
    public = finals.build(batch[0])
    catalog = {m["material_id"]: m for m in public["materials"]}
    topics = {i["indicator_id"] for i in public["indicators"]}

    def synthetic(path):
        events = []
        for sid in ("D01", "D99"):
            for index, node in enumerate(evaluation.NODES):
                rid = f"{sid}-{node}-Q001"
                absent = sid == "D99" and node == "N01"
                score = None if absent or node == "H2" else 1
                output = [
                    rid,
                    sid,
                    "OLD" if index < 2 else "NEW",
                    node,
                    "Q001",
                    "不计入" if score is None else "计入",
                    "" if score is None else score,
                    1,
                    "",
                    "",
                    "",
                    "private-file",
                    "",
                ]
                events.append(
                    dict(
                        record_id=rid,
                        node_id=node,
                        student_id=sid,
                        material_id="Q001",
                        score=score,
                        max_score=1,
                        flags=[],
                        process_lines=[],
                        point_scores=[] if score is None else [dict(point_id="Q001P1", score=1)],
                        answer_normalized="",
                        submitted_at=str(index),
                        absent=absent,
                        output=output,
                    )
                )
        return {"D01": "NEW", "D99": "OTHER"}, (
            [evaluation.ANSWER, evaluation.DIAG],
            catalog,
            topics,
            events[::-1],
            {},
        )

    monkeypatch.setattr(evaluation, "rostered_exports", synthetic)
    with pytest.raises(ValueError, match="curriculum"):
        evaluation.load_evaluation(None, [])
    return public, evaluation.load_evaluation(None, public["materials"])


def test_evaluation_views(datasets, tmp_path):
    from knowflow.web.teacher_workspace import Workspace

    public, data = datasets
    assert len(finals.records(data)) == 3
    assert len(finals.records(data, stage="practice")) == 2
    assert not finals.records(data, stage="supplement")
    assert not finals.records(public, stage="practice")
    ws = Workspace(data, AuthStore(tmp_path / "test.json", "D01"), None)
    assert not ws.books
    assert ws.roster["D01"] == "NEW" and ws.sources["D01-N01-Q001"]["class_id"] == "OLD"
    assert ws.rows("D01", "formal")[0]["repeat_of"] is None
    assert ws.rows("D01", "combined")[1]["repeat_of"] == "D01-H1-Q001"


def test_roster_upgrade(datasets, tmp_path):
    public, _ = datasets
    path = tmp_path / "users.json"
    old = AuthStore(path, "D01", password="old-password")
    old.update_profile("D01", {"username": "renamed", "display_name": "小满"})
    old._users["teacher"]["teacher_classes"] = ["group"]
    old._save()
    before = json.loads(path.read_bytes())["users"]
    students = [*public["students"], {"student_id": "no-records", "class_id": "group"}]
    auth = AuthStore.for_roster(path, students)
    assert auth.student_accounts("D01") == ["renamed"]
    assert auth.authenticate("renamed", "old-password").display_name == "小满"
    assert auth.authenticate("D02", "123456").student_id == "D02"
    assert auth.authenticate("no-records", "123456").role == "student"
    saved = path.read_bytes()
    users = json.loads(saved)["users"]
    assert users[:len(before)] == before
    assert len({u["salt"] for u in users}) == len(students) + 1
    AuthStore.for_roster(path, students)
    assert path.read_bytes() == saved
    with pytest.raises(ValueError):
        AuthStore.for_roster(path, [*students, {"student_id": "renamed"}])
    assert path.read_bytes() == saved


def test_login_isolation(datasets, tmp_path):
    public, data = datasets
    public_auth = AuthStore.for_roster(tmp_path / "a.json", public["students"], "public-password")
    accounts = AuthStore.for_roster(tmp_path / "b.json", data["students"], "eval-password")
    accounts._users["teacher"]["teacher_classes"] = ["NEW"]
    app = create_server(
        tmp_path,
        public,
        0,
        auth=public_auth,
        finals=True,
        journal_path=tmp_path / "journal.db",
        evaluation=(data, accounts),
    )
    thread = threading.Thread(target=app.serve_forever, daemon=True)
    thread.start()

    def call(path, cookie="", body=None, status=200, dataset=None):
        conn = HTTPConnection("127.0.0.1", app.server_port, timeout=5)
        headers = {
            "Cookie": cookie,
            "Content-Type": "application/json",
            "X-KnowFlow-Login": "1",
            "X-KnowFlow-Teacher": "1",
            "X-KnowFlow-Companion": "1",
            "X-KnowFlow-Viewer": "D01",
        }
        if dataset:
            headers["X-KnowFlow-Dataset"] = dataset
        conn.request(
            "GET" if body is None else "POST",
            path,
            None if body is None else json.dumps(body),
            headers,
        )
        response = conn.getresponse()
        raw = response.read()
        conn.close()
        assert response.status == status, raw
        if path == "/login":
            return raw
        if path == "/api/login" and status == 200:
            return response.getheader("Set-Cookie").split(";")[0]
        return json.loads(raw)

    try:
        assert b'id="batches" hidden' not in call("/login")
        login = dict(username="D01", password="public-password")
        first = call("/api/login", body=login)
        second = dict(username="D01", password="eval-password", dataset_id=finals.EVAL)
        call("/api/login", body=dict(second, dataset_id=[]), status=400)
        call("/api/login", body=dict(login, dataset_id=finals.EVAL), status=401)
        other = call("/api/login", body=second)
        assert call("/api/finals?dataset_id=finals-eval", first)["dataset_id"] == finals.PUBLIC
        assert call("/api/session", other)["dataset_id"] == finals.EVAL
        student = call("/api/finals", other)
        assert student["star_progress"]["dataset_id"] == finals.EVAL
        assert student["star_progress"]["books"] == []
        call("/api/finals/books/B05", status=401)
        call("/api/finals/books/B05?dataset_id=finals-public", other, status=404)
        assert student["student_report"]["supplement_count"] == 1
        assert student["student_report"]["supplement_total"] == 2
        assert "D99" not in str(student) and "private-file" not in str(student)
        journal = "/api/finals/companion"
        base = "/api/finals/teacher/"
        for credentials, roster in [(login, public["students"]), (second, data["students"])]:
            for row in roster:
                sid = row["student_id"]
                cookie = call("/api/login", body=dict(credentials, username=sid))
                page = call("/api/finals?student_id=D01", cookie)
                assert page["star_progress"]["student_id"] == sid
                assert all(r["student_id"] == sid for r in page["attempts"])
                assert set(page["student_report"]["trace"]) <= {
                    r["record_id"] for r in page["attempts"]
                }
                call(base + "preview", cookie, dict(student="D01"), 403)
        call(journal, cookie, status=403)  # stale D01 viewer header with D99 session
        call(journal, other, status=409, dataset=finals.PUBLIC)
        call(journal, other, dict(op="advise"), 403)
        call(
            journal,
            other,
            dict(op="style", viewer="D01", revision=call(journal, other)["revision"], style="举例"),
        )
        assert call(journal, first)["style"] != call(journal, other)["style"]
        teacher = call("/api/login", other, dict(second, username="teacher"))
        call("/api/finals", other, status=401)
        assert call(base + "preview", teacher, dict(student="D01"), dataset=finals.EVAL) == student
        call(base + "preview", teacher, dict(student="D99"), 403)
        call(base + "preview", teacher, dict(student="D01"), 409, dataset=finals.PUBLIC)
        assert call("/api/session", teacher)["role"] == "teacher"
        call(journal, teacher, status=403)
        call(base + "bootstrap", first, status=403)
        assert len(call(base + "bootstrap", teacher)["students"]) == 1
        call(base + "student", teacher, dict(student="D99"), 403)
        call(base + "ask", teacher, dict(question="test", key="blocked"), 403)
        audit = call("/api/finals", teacher)
        assert audit["quality"]["practice"]["pending"] == 1
        assert {r["student_id"] for r in audit["attempts"]} == {"D01"}
    finally:
        app.shutdown()
        app.server_close()
        thread.join()
