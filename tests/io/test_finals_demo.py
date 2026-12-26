"""Exercise the public demo with source files and official accounts unavailable."""

import json
import threading
from http.client import HTTPConnection

from knowflow.io import finals
from knowflow.web.auth import AuthStore
from knowflow.web.server import create_server


def test_bundled_demo_without_originals(tmp_path, monkeypatch):
    def unavailable(*_args, **_kwargs):
        raise AssertionError("demo tried to read official inputs")

    monkeypatch.setattr(finals, "parse_inputs", unavailable)
    snapshot = finals.load(finals.DEMO)
    assert snapshot["sources"] == []
    assert snapshot["quality"]["supplement"]["repeats"] > 0
    auth = AuthStore.for_roster(tmp_path / "demo-users.json", snapshot["students"])
    server = create_server(
        tmp_path, snapshot, 0, auth=auth, finals=True, journal_path=tmp_path / "demo.sqlite3"
    )
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    def request(path, *, body=None, cookie="", viewer="", status=200):
        headers = {
            "Cookie": cookie,
            "Content-Type": "application/json",
            "X-KnowFlow-Login": "1",
            "X-KnowFlow-Teacher": "1",
            "X-KnowFlow-Companion": "1",
            "X-KnowFlow-Viewer": viewer,
            "X-KnowFlow-Dataset": finals.DEMO,
        }
        connection = HTTPConnection("127.0.0.1", server.server_port, timeout=5)
        try:
            connection.request(
                "GET" if body is None else "POST",
                path,
                body=None if body is None else json.dumps(body),
                headers=headers,
            )
            response = connection.getresponse()
            data = response.read()
            assert response.status == status, data
            if path == "/api/login":
                return response.getheader("Set-Cookie").split(";", 1)[0]
            return json.loads(data)
        finally:
            connection.close()

    try:
        request("/api/finals", status=401)
        teacher = request("/api/login", body={"username": "teacher", "password": "123456"})
        base = "/api/finals/teacher/"
        roster = request(base + "bootstrap", cookie=teacher)
        assert roster["dataset_id"] == finals.DEMO
        assert roster["books"] == []
        request("/api/finals/books/B02", cookie=teacher, status=404)
        assert len({student["classroom"] for student in roster["students"]}) == 2
        report = request(base + "student", body={"student": "DEMO01"}, cookie=teacher)
        assert report["signals"] and report["issues"]
        assert request(base + "classrooms", body={}, cookie=teacher)["comparisons"]
        preview = request(base + "preview", body={"student": "DEMO01"}, cookie=teacher)

        for row in roster["students"]:
            sid = row["id"]
            student = request("/api/login", body={"username": sid, "password": "123456"})
            page = request("/api/finals?student_id=DEMO06", cookie=student)
            assert page["star_progress"]["student_id"] == sid
            assert page["star_progress"]["books"] == []
            assert {r["student_id"] for r in page["attempts"]} == {sid}
            chart = page["student_report"]
            assert chart["trace"]
            if sid == "DEMO01":
                assert preview == page and chart["supplement_count"] > 0
                journal = request("/api/finals/companion", cookie=student, viewer=sid)
                assert journal["style"]
            if sid == "DEMO02":
                assert any(
                    item["skill"] == "flip" and item["change"] == "改判" for item in chart["items"]
                )
    finally:
        server.shutdown()
        thread.join(timeout=5)
        server.server_close()
