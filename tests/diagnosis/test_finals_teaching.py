"""Synthetic checks for the curriculum, evidence and intervention join."""

from test_finals_diagnosis import fixture, sample

from knowflow.diagnosis.finals import analyze
from knowflow.diagnosis.finals.skills import SKILLS
from knowflow.diagnosis.finals.teaching import route, teaching_plan
from knowflow.web.star_progress import star_diagnosis


def test_positive_probe_excludes_negative_divisor():
    bank = {q: sample([], key=q)[1] for q in ("Q038", "Q061", "Q062", "Q063")}
    questions, plan = teaching_plan(
        "positive", SKILLS["positive"], "待核实", bank, {"Q038"}, [], []
    )
    assert questions == ["Q038"] and plan["probe"]["id"] == "KF-positive"


def test_paths_are_question_specific():
    assert route("T00I2", "T03I2", "Q064P2") == ["T00I2", "T03I1", "T03I2"]
    assert not route("T00I2", "T03I2", "Q064P3")
    assert not route("T00I2", "T03I1", "Q999P1")


def test_scoped_practice_and_replay():
    data = fixture()
    for code in ("Q073", "Q074", "Q075"):
        m = sample([], key=code, main="T00I2")[1]
        m.update(content="practice " + code, options="choices", answer="hidden")
        data["materials"].append(m)
    data["dataset_id"] = "finals-public"
    result = analyze(data)
    report = star_diagnosis(data, "A", with_report=True)["student_report"]
    item = next(i for i in report["items"] if i["skill"] == "quotient")
    assert item["materials"][0] == "Q073"
    assert item["plan"]["return_to"] == "Q061"
    assert item["plan"]["route"] == ["T00I2", "T03I1"]
    assert not item["plan"]["reused"]
    assert set(item["plan"]["branches"]) == {"independent", "repeat_error", "uncertain"}
    assert item["plan"] == next(
        c["plan"] for c in result["changes"] if c["student_id"] == "A" and c["skill"] == "quotient"
    )
    assert report["practice_questions"]["Q073"] == "practice Q073\nchoices"
    assert "Q075" not in report["practice_questions"]
    assert "hidden" not in str(report)


def test_replays_are_not_transfer():
    data = fixture()
    doc = star_diagnosis(data, "A", with_report=True)["student_report"]
    item = next(i for i in doc["items"] if i["skill"] == "quotient")
    assert item["plan"]["reused"] == ["Q061"]
    assert item["plan"]["probe"]["id"] == "KF-quotient"
    assert "新题" in item["plan"]["branches"]["independent"]
