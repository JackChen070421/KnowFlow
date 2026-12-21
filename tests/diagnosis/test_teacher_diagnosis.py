"""Synthetic students only. Keep model transport, permissions and replay testable offline."""

import json

import pytest
from test_finals_diagnosis import fixture

from knowflow.llm.summary import summary_errors
from knowflow.web import teacher_queries
from knowflow.web.auth import Account, AuthStore
from knowflow.web.teacher_workspace import Workspace


@pytest.fixture
def lab(tmp_path):
    demo = fixture()
    demo["dataset_id"] = "finals-public"
    store = AuthStore(tmp_path / "teachers.json", "A")
    return Workspace(demo, store, None), Account("teacher", "teacher", None, "demo")


def test_replay_and_peer(lab):
    ws, teacher = lab
    first = ws.request(teacher, "student", dict(student="A", stage="first"))
    assert not first["refs"] and first["overall"]["rate"] is None
    base = ws.request(teacher, "student", dict(student="A"))
    after = ws.request(teacher, "student", dict(student="A", stage="combined"))
    assert base["overall"] == after["overall"]
    assert len(base["refs"]) == 1 and len(after["refs"]) == 4
    assert any(c["skill"] == "quotient" and c["after"] == "持续存在" for c in after["changes"])
    assert not ws.request(teacher, "student", dict(student="C"))["issues"]
    assert ws.request(teacher, "ask", dict(question="商错但方向正确"))["ids"] == ["A"]
    assert ws.request(teacher, "ask", dict(question="哪些学生把商算错了，但不等号方向是对的？"))[
        "ids"
    ] == ["A"]
    assert ws.request(teacher, "ask", dict(question="商正确但方向错误"))["ids"] == ["B"]
    assert ws.request(teacher, "ask", dict(question="同分异因"))["ids"] == ["A", "B"]
    assert ws.request(teacher, "compare", dict(student="A", peer="B"))["items"][0]["item"] == "Q061"
    with pytest.raises(LookupError):
        ws.request(teacher, "evidence", dict(student="A", record="E1"))
    ws.auth._users["teacher"]["teacher_classes"] = ["A"]
    assert len(ws.request(teacher, "bootstrap", {})["students"]) == 1
    with pytest.raises(PermissionError):
        ws.request(teacher, "compare", dict(student="A", peer="B"))
    assert not ws.request(teacher, "ask", dict(question="同分异因"))["ids"]


def test_classroom_comparison_is_scoped(lab):
    ws, teacher = lab
    view = ws.request(teacher, "classrooms", {"stage": "combined"})["comparisons"]
    assert len(view) == 1 and view[0]["node"] == "N02"
    a, b = view[0]["sides"]
    assert a["causes"][0]["teaching"] != b["causes"][0]["teaching"]
    assert a["causes"][0]["opportunities"] == 1
    assert "record_id" not in str(view)
    assert not ws.request(teacher, "classrooms", {"stage": "first"})["comparisons"]
    ws.auth._users["teacher"]["teacher_classes"] = ["A"]
    assert not ws.request(teacher, "classrooms", {})["comparisons"]


def test_probe_guide_is_teacher_only(lab):
    from knowflow.diagnosis.finals.teaching import PROBES
    from knowflow.web.star_progress import star_diagnosis

    ws, teacher = lab
    detail = ws.request(teacher, "student", dict(student="A", stage="combined"))
    item = next(i for i in detail["issues"] if i["skill"] == "quotient")
    assert item["probe_guide"]["solution"] == PROBES["quotient"]["solution"]
    assert "probe_guide" not in ws.diagnoses("A", "combined")[0]
    own = star_diagnosis(ws.data, "A", with_report=True)
    assert item["probe_guide"]["solution"] not in str(own)
    assert "probe_guide" not in str(own)


def test_model_cannot_select_new_evidence(lab, monkeypatch):
    ws, teacher = lab
    calls = []
    response = {
        "kind": "student_summary",
        "ref_id": "teacher",
        "text": "请让学生单独核对商的符号，再比较不等号的方向。",
        "cited_ids": ["IS-000-01"],
    }

    class Stub:
        def complete(self, system, user):
            calls.append(json.loads(user))
            assert not summary_errors(calls[-1])
            assert not any(x in user for x in ("私有问题", "E0", "secret_key", "Q061", "-2x"))
            return json.dumps(response)

    monkeypatch.setattr(teacher_queries, "model_client", lambda *a, **kw: Stub())
    payload = dict(student="A", question="私有问题", key="secret_key")
    reply = ws.request(teacher, "ask", payload)
    assert calls and reply["ai"] and response["text"] in reply["message"]
    response["cited_ids"] = ["IS-000-99"]
    assert not ws.request(teacher, "ask", payload)["ai"]
    response["cited_ids"] = ["IS-000-01"]
    response["text"] = "错误次数9999次，完全掌握。"
    assert not ws.request(teacher, "ask", payload)["ai"]
    assert not ws.request(teacher, "ask", dict(payload, question="我要看聊天原话"))["ids"]
    assert len(calls) == 3


def test_groups_only_include_shared_current_direct_errors(lab, monkeypatch):
    from jsonschema import validate

    from knowflow.web.teacher_workspace import REQUEST

    ws, teacher = lab

    def diagnoses(sid, stage):
        if stage == "first":
            return []
        return [
            dict(skill="flip", label="方向", errors=1, category="待核实"),
            dict(skill="hint", label="间接", errors=0, category="无法判断"),
            dict(skill="old", label="历史", errors=2, category="已改正"),
        ]

    monkeypatch.setattr(ws, "diagnoses", diagnoses)
    groups = ws.request(teacher, "groups", {})["groups"]
    assert len(groups) == 1
    validate(groups[0], REQUEST.schema["$defs"]["group"])
    assert groups[0]["ids"] == sorted(ws.roster)
    assert ws.request(teacher, "groups", {"stage": "first"})["groups"] == []
    assert ws.request(teacher, "groups", {"classroom": "A"})["groups"] == []
    ws.auth._users["teacher"]["teacher_classes"] = ["A"]
    assert ws.request(teacher, "groups", {})["groups"] == []


def test_pair_summaries_respect_phase_and_order(lab):
    from jsonschema import validate

    from knowflow.web.teacher_workspace import REQUEST

    ws, teacher = lab
    payload = dict(student="B", peer="A")
    early = ws.request(teacher, "compare", dict(payload, stage="first"))
    assert all(s["rate"] is None for s in early["summaries"])
    extra = ws.request(teacher, "compare", dict(payload, stage="combined"))
    left, right = extra["summaries"]
    for side in extra["summaries"]:
        validate(side, REQUEST.schema["$defs"]["comparisonSummary"])
        assert side["topic"]["node"] == "N02"
        assert side["topic"]["score"] == 2
        assert side["topic"]["possible"] == 3
        assert side["records"] == 1
    assert left["topic"]["cause"] != right["topic"]["cause"]
    assert left["issues"][0]["skill"] == "flip"
    assert right["issues"][0]["category"] == "持续存在"
