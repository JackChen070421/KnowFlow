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
    assert "materials" not in teacher and "star_progress" not in teacher
    assert "student_report" not in teacher
    auth = AuthStore(tmp_path / "users.json", "D01")
    assert auth.student_display_names() == {}
    auth.update_profile("D01", {"display_name": "小满"})
    assert auth.student_display_names() == {"D01": "小满"}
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
        for asset in ("star-curriculum", "star-map", "star-geometry", "star-template",
                      "star-student", "star-planets", "star-practice", "star-life", "star-growth",
                      "star-labels"):
            assert get(f"/{asset}.mjs")[0] == 200
        assert get("/star-student.css")[0] == 200
        code, body = get("/api/finals?student_id=D02")
        result = json.loads(body)
        assert code == 200 and result["quality"] is None
        progress = result["star_progress"]
        report = result["student_report"]
        assert "D02" not in json.dumps(report)
        assert set(report["trace"]) == {
            r["record_id"] for r in result["attempts"] if r["decision"] == "included"
        }
        assert progress["student_id"] == "D01" and "D02" not in json.dumps(progress)
        own = {r["record_id"] for r in finals.records(data, student_id="D01")}
        assert all(set(issue["evidence_ids"]) <= own for issue in progress["issues"])
        for step in progress["history"]["formal"].values():
            assert set(step["ids"]) <= own
        assert "FS0001" not in json.dumps(progress["history"]["formal"])
        assert "process_raw" not in json.dumps(progress["history"])
        assert any(r["name"] == "小满" and r["self"] for r in progress["ranks"]["all"]["leaders"])
        assert sum(item["count"] for item in progress["items"].values()) == len(
            finals.records(data, student_id="D01")
        )
        evaluation = project(dict(data, dataset_id=finals.EVAL), Account("D01", "student", "D01", "A"))
        assert "star_progress" not in evaluation and "student_report" not in evaluation
        assert {r["student_id"] for r in result["attempts"]} == {"D01"}
        assert all("flags" not in r for r in result["attempts"])
        client.request("POST", "/api/feedback", body=b"{}")
        assert client.getresponse().status == 403
        client.close()
    finally:
        server.shutdown()
        server.server_close()
        thread.join()


def test_student_rank_is_class_only_and_skips_missing_and_supplement():
    from knowflow.web.star_progress import formal_progress

    students = [dict(student_id=k, class_id=c) for k, c in
                (("a", "1"), ("b", "1"), ("c", "1"), ("d", "2"), ("e", "1"))]
    rows = [dict(source="formal", student_id=k, material_id="q", decision="included",
                 score=v, max_score=10) for k, v in (("a", 8), ("b", 8), ("c", 10), ("d", 10))]
    data = dict(students=students, materials=[dict(kind="question", material_id="q",
                indicator_ids=["T01I1"])], attempts=rows + [
                    dict(rows[0], source="supplement", score=0),
                    dict(rows[0], decision="quarantined", score=0)])
    result = formal_progress(data, "a", {"a": "云舟", "b": "星野", "c": "青禾"})
    assert result["ranks"]["all"] == result["ranks"]["T01"] == {
        "rank": 2, "percent": 80, "count": 3, "bands": {90: 1, 80: 2},
        "leaders": [
            {"rank": 1, "name": "青禾", "self": False, "percent": 100},
            {"rank": 2, "name": "云舟", "self": True, "percent": 80},
            {"rank": 2, "name": "星野", "self": False, "percent": 80},
        ],
    }
    assert formal_progress(data, "e")["ranks"]["all"]["rank"] is None
    assert formal_progress(data, "unknown") is None


def test_leaderboard_names_are_class_scoped_with_no_peer_ids_or_scores():
    from knowflow.web.star_progress import replay_standings

    keys = [f"S{i:02}" for i in range(8)]
    names = dict(zip(keys, ["青禾", "云舟", "月白", "清川", "星野", "小满", "外班", "未测"], strict=True))
    students = [dict(student_id=k, group_id="other" if k == "S06" else "ours") for k in keys]
    profiles = {
        k: {"knowledge_states": [
            dict(knowledge_id="K", mastery=score, evidence_count=int(k != "S07"))
        ]} for k, score in zip(keys, [0.95, 0.95, 0.83, 0.8, 0.7, 0.5, 1, 1], strict=True)
    }
    snapshot = dict(students=students, profiles={"exam": profiles}, knowledge_base={
        "curriculum_graph": {"nodes": [dict(theme_index=0, knowledge_ids=["K"])]}
    })
    result = replay_standings(snapshot, "S05", names)["exam"]
    assert result["T01"] == result["all"]
    rank = result["all"]
    assert rank["count"] == rank["rank"] == 6
    assert [r["rank"] for r in rank["leaders"]] == [1, 1, 3, 4, 5]
    assert [r["name"] for r in rank["leaders"]] == list(names.values())[:5]
    assert all(set(r) == {"rank", "name", "self"} and not r["self"] for r in rank["leaders"])
    anonymous = replay_standings(snapshot, "S00", {"S00": "学生 S00"})["exam"]
    assert anonymous["all"]["leaders"][0]["self"]
    assert not any(k in json.dumps(anonymous) for k in keys)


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
