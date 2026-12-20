"""Student-facing projections must agree with task 2, including missing and new issues."""

import json

import pytest
from test_finals_diagnosis import fixture

from knowflow.diagnosis.finals import analyze
from knowflow.web.report_demo import choose_case, demo_server
from knowflow.web.star_progress import star_diagnosis


def test_student_report_projects_only_own_evidence():
    data = fixture()
    out = analyze(data)
    for sid in "ABC":
        doc = star_diagnosis(data, sid, with_report=True)["student_report"]
        expected = [c for c in out["changes"] if c["student_id"] == sid]
        assert [i["skill"] for i in doc["items"]] == [c["skill"] for c in expected]
        own = {r["record_id"] for r in data["attempts"] if r["student_id"] == sid}
        assert set(doc["trace"]) == own
        for item, ref in zip(doc["items"], expected, strict=True):
            for k in (
                "before",
                "after",
                "change",
                "counts",
                "added_ids",
                "action_before",
                "action_after",
                "materials",
            ):
                assert item[k] == ref[k]
            assert all(o["record_id"] in own for o in item["evidence"])
            assert set(item["context_ids"] + item["support_ids"]) <= own
        assert "answer_raw" not in json.dumps(doc)
        assert "process_raw" not in json.dumps(doc)
        assert doc["supplement_count"] == (3 if sid == "A" else 0)
    a = star_diagnosis(data, "A", with_report=True)["student_report"]
    item = next(i for i in a["items"] if i["skill"] == "quotient")
    assert (item["before"], item["after"]) == ("待核实", "持续存在")
    assert item["evidence"][0]["line"] == 3
    assert item["paths"][0]["indicators"] == ["T00I2", "T03I1"]
    assert "student_report" not in star_diagnosis(data, "A")


def test_student_report_no_false_supplement():
    data = fixture()
    for a in data["attempts"]:
        if a["node_id"] == "N03":
            a.update(decision="unscored", status="pending")
    doc = star_diagnosis(data, "A", with_report=True)["student_report"]
    assert doc["supplement_count"] == 0 and doc["supplement_total"] == 3
    assert all(not i["after"] for i in doc["items"])
    assert set(doc["trace"]) == {"E0"}


def test_report_demo_is_ephemeral_and_public_only(tmp_path):
    data = fixture()
    with pytest.raises(ValueError, match="公开"):
        choose_case(data)
    data["dataset_id"] = "finals-public"
    assert choose_case(data) == "A"
    with demo_server(data, tmp_path, "test-only") as http:
        assert http.server_address[0] == "127.0.0.1"
        accounts = json.loads((tmp_path / "demo.json").read_bytes())["users"]
        assert [(x["role"], x["student_id"]) for x in accounts] == [("student", "A")]
    data["attempts"] = [r for r in data["attempts"] if r["node_id"] != "N03"]
    with pytest.raises(ValueError, match="没有补充"):
        choose_case(data)
