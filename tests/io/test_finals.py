"""Synthetic end-to-end finals gates. No local competition files required."""

import csv
import json
import threading
from http.client import HTTPConnection

import pytest

from knowflow.io import AdaptError, finals
from knowflow.io.finals_input import FILES, normalize
from knowflow.web.auth import Account, AuthStore
from knowflow.web.finals import project
from knowflow.web.server import create_server


def rewrite(path, mutate):
    with path.open(encoding="utf-8", newline="") as f:
        rows = list(csv.reader(f))
    mutate(rows)
    with path.open("w", encoding="utf-8", newline="") as f:
        csv.writer(f).writerows(rows)


@pytest.fixture
def batch(mini_dataset):
    raw = mini_dataset.raw

    def add_column(rows):
        for i, r in enumerate(rows):
            r.insert(-1, "涉及指标" if i == 0 else ("T01I1" if i == 2 else ""))

    rewrite(raw / FILES["materials"], add_column)
    rewrite(
        raw / FILES["nodes"],
        lambda rows: rows.append(["N03", "2026-06-24", "T01、T02", "补充", "Q001、Q002"]),
    )
    with (raw / FILES["records"]).open(encoding="utf-8") as f:
        header = next(csv.reader(f))
    with (raw / FILES["supplement"]).open("w", encoding="utf-8", newline="") as f:
        csv.writer(f).writerows(
            [
                header,
                [
                    "FS0001",
                    "D01",
                    "Q001",
                    "T01",
                    "N03",
                    "another-event",
                    "1",
                    "2026-06-24T09:10:00+08:00",
                    "已评分",
                    "1",
                    "1",
                    "−2x>=3",
                    "1. x²\n2. −2x>=3",
                    "Q001P1=1",
                ],
            ]
        )
    return raw, mini_dataset.out


def test_views_and_audit(batch):
    raw, out = batch
    data = finals.run(raw=raw, out=out)
    assert data == finals.load(out=out) == finals.run(raw=raw, out=out, verify=True)
    assert data["materials"][1]["involved_indicator_ids"] == ["T01I1"]
    assert data["quality"]["formal"] == dict(
        rows=10,
        events=9,
        scored=7,
        pending=1,
        not_attempted=1,
        participants=2,
        quarantined=4,
        included=3,
        superseded=1,
        repeats=0,
    )
    audit = {r["record_id"]: r for r in finals.records(data, view="audit")}
    assert audit["DR0006"]["superseded_by"] == "DR0007"
    assert "date_review" in audit["DR0007"]["flags"]
    assert audit["DR0007"]["decision"] == "included"
    assert "answer_review" in audit["DR0002"]["flags"]
    for num, flag in [
        (5, "out_of_range"),
        (8, "point_total"),
        (9, "outside_node"),
        (10, "theme_mismatch"),
    ]:
        assert flag in audit[f"DR{num:04}"]["flags"]
    assert len(finals.records(data, view="latest")) == 9
    assert len(finals.records(data)) == 3
    assert len(finals.records(data, stage="combined")) == 4
    assert finals.records(data, stage="supplement", student_id="D02") == []
    (extra,) = finals.records(data, stage="supplement")
    assert extra["flags"] == ["repeat_item"] and extra["answer_normalized"] == "-2x≥3"
    assert extra["process_lines"] == ["1. x²", "2. -2x≥3"]
    assert extra["process_raw"] == "1. x²\n2. −2x>=3"
    assert normalize("－x＜＝2") == "-x≤2"
    assert data["quality"]["supplement"]["participants"] == 1
    assert all(r["source"] == "formal" for r in finals.records(data))
    with pytest.raises(ValueError):
        finals.records(data, stage="latest")


@pytest.mark.parametrize(
    "column,value",
    [
        (0, "DR0001"),
        (1, "missing"),
        (2, "missing"),
        (4, "N02"),
        (6, "bad"),
        (7, "bad"),
        (8, "bad"),
        (13, "bad"),
    ],
)
def test_bad_input_preserves_last_build(batch, column, value):
    raw, out = batch
    good = finals.run(raw=raw, out=out)
    rewrite(raw / FILES["supplement"], lambda rows: rows[1].__setitem__(column, value))
    with pytest.raises(AdaptError):
        finals.run(raw=raw, out=out)
    assert finals.load(out=out) == good


def test_duplicate_revision_and_missing_header(batch):
    raw, _ = batch
    rewrite(raw / FILES["records"], lambda rows: rows[7].__setitem__(6, "1"))
    with pytest.raises(AdaptError, match="revision"):
        finals.build(raw)
    rewrite(raw / FILES["materials"], lambda rows: rows[0].pop())
    with pytest.raises(AdaptError, match="header"):
        finals.build(raw)


def test_verify_integrity_and_isolation(batch):
    raw, out = batch
    finals.run(finals.EVAL, raw=raw, out=out)
    with pytest.raises(AdaptError):
        finals.load(out=out)
    with pytest.raises(AdaptError):
        finals.run(raw=raw, out=out)
    with pytest.raises(AdaptError):
        finals.run(raw=raw, out=raw)
    path = out / "dataset.json"
    path.write_bytes(path.read_bytes() + b" ")
    with pytest.raises(AdaptError, match="stale"):
        finals.run(finals.EVAL, raw=raw, out=out, verify=True)


def test_read_only_teacher_and_student(batch, tmp_path):
    raw, _ = batch
    data = finals.build(raw)
    teacher = project(data, Account("a", "teacher", None, "A"))
    assert len(teacher["attempts"]) == 11
    assert "materials" not in teacher
    auth = AuthStore(tmp_path / "users.json", "D01")
    token = auth.new_session(Account("D01", "student", "D01", "A"))
    from knowflow.web.server import COOKIE_NAME

    server = create_server(tmp_path, data, 0, auth=auth, finals=True)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        client = HTTPConnection("127.0.0.1", server.server_port, timeout=5)

        def get(path, login=True):
            headers = {"Cookie": f"{COOKIE_NAME}={token}"} if login else {}
            client.request("GET", path, headers=headers)
            response = client.getresponse()
            return response.status, response.read()

        assert get("/api/finals", False)[0] == 401
        assert get("/api/snapshot")[0] == 404
        page = get("/student")[1]
        assert b"finals.js" in page and b'id="open-map" hidden' in page
        for asset in ("star-curriculum", "star-map", "star-geometry", "star-template"):
            assert get(f"/{asset}.mjs")[0] == 200
        code, body = get("/api/finals?student_id=D02")
        result = json.loads(body)
        assert code == 200 and result["quality"] is None
        assert {r["student_id"] for r in result["attempts"]} == {"D01"}
        assert all("flags" not in r for r in result["attempts"])
        client.request("POST", "/api/feedback", body=b"{}")
        assert client.getresponse().status == 403
        client.close()
    finally:
        server.shutdown()
        server.server_close()
        thread.join()


def test_baseline_independent_of_supplement(batch):
    raw, _ = batch
    original = finals.build(raw)
    rewrite(raw / FILES["supplement"], lambda rows: rows.pop())
    without = finals.build(raw)
    assert finals.records(original, view="audit") == finals.records(without, view="audit")
    assert original["quality"]["formal"] == without["quality"]["formal"]
    assert without["quality"]["supplement"]["participants"] == 0


def test_loader_rejects_edited_accounting(batch):
    raw, out = batch
    data = finals.run(raw=raw, out=out)
    data["quality"]["formal"]["included"] += 1
    (out / "dataset.json").write_text(json.dumps(data), encoding="utf-8")
    with pytest.raises(AdaptError, match="inconsistent"):
        finals.load(out=out)


def test_public_manifest_contract():
    from knowflow.contracts import repo_root

    pins = repo_root() / "data/manifests"
    package = json.loads((pins / "finals-public.structure.json").read_bytes())
    baseline = json.loads((pins / "finals-public.expected.json").read_bytes())
    assert package["dataset_id"] == baseline["dataset_id"] == finals.PUBLIC
    assert baseline["schema_version"] == finals.VERSION
    assert {item["path"] for item in package["files"]} >= set(FILES.values())
    assert baseline["counts"]["indicators"] == 11
    assert baseline["counts"]["materials"] == 88
    assert baseline["quality"]["formal"]["included"] == 1016
    assert baseline["quality"]["supplement"]["participants"] == 12
    assert len(baseline["sha256"]) == 64
