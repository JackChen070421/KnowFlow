"""Synthetic probes, independent of competition files and user identity."""

import csv
import json

import pytest

from knowflow.diagnosis.finals import analyze, export, verify
from knowflow.diagnosis.finals.profiles import classify
from knowflow.diagnosis.finals.steps import assess


def sample(lines, scores=(1, 1, 0), key="Q061", main="T03I1", rid="X1", student="A", node="N02"):
    points = [{"point_id": f"{key}P{i}", "score": v} for i, v in enumerate(scores, 1)]
    mat = dict(
        material_id=key,
        content="2(x-3)-3(x+1)=4" if key == "Q055" else "3-2(x-1)≥9",
        indicator_ids=[main],
        kind="question",
        involved_indicator_ids=["T00I2", "T01I2", "T02I1"],
        theme_id=main[:3],
        rubric=[dict(point_id=p["point_id"], label="测试", max_score=1) for p in points],
    )
    rec = dict(
        material_id=key,
        node_id=node,
        student_id=student,
        record_id=rid,
        source="formal" if node != "N03" else "supplement",
        decision="included",
        status="scored",
        submitted_at="2026-01-01",
        score=sum(scores),
        max_score=len(scores),
        flags=[],
        process_lines=lines,
        point_scores=points,
        answer_normalized="",
        theme_id=main[:3],
    )
    return rec, mat


def wrong(trace):
    return {o["skill"] for o in trace["observations"] if o["verdict"] == "error"}


def test_same_points_distinct_causes_and_double_error():
    for final, expected in [
        ("x≤3", {"quotient"}),
        ("x≥-3", {"flip"}),
        ("x≥3", {"quotient", "flip"}),
    ]:
        rec, mat = sample(["1. 7-2x+1≥14", "2. -2x≥6", final])
        rec["point_scores"].reverse()
        assert wrong(assess(rec, mat)) == expected


def test_expansion_follow_through():
    row = assess(*sample(["2x-6-3x+3=4", "-x=7", "x=-7"], (0, 0, 0), "Q055", "T02I1"))
    assert wrong(row) == {"bracket"}
    assert row["direct"] == ["Q055P1"]
    assert row["carried"] == ["Q055P2", "Q055P3"]
    # The student can also introduce an independent second error.
    row = assess(*sample(["2x-6-3x+3=4", "-x=7", "x=7"], (0, 0, 0), "Q055", "T02I1"))
    assert wrong(row) == {"bracket", "quotient"}
    assert "Q055P3" not in row["carried"]


def test_unobserved_zero_is_not_a_root():
    row = assess(*sample([], (0, 0, 0)))
    assert not wrong(row) and not row["carried"] and len(row["review"]) == 3


@pytest.mark.parametrize(
    ("nodes", "expected"),
    [
        ([], "无法判断"),
        ([("N02", True)], "待核实"),
        ([("N01", True), ("N01", True), ("N02", False), ("N02", False)], "已改正"),
        ([("N02", False)] * 3 + [("N02", True)], "偶发"),
        ([("N02", True)] * 3, "持续存在"),
        ([("N02", False)] * 3, "未发现问题"),
    ],
)
def test_categories(nodes, expected):
    assert classify(nodes) == expected


def fixture():
    series = [sample(["3-2x+2≥9", "-2x≥4", "x≤2"], rid="E0")]
    for j in range(3):
        series.append(sample(["3-2x+2≥9", "-2x≥4", "x≤2"], rid=f"S{j}", node="N03"))
    series.append(sample(["3-2x+2≥9", "-2x≥4", "x≥-2"], rid="E1", student="B"))
    return dict(
        dataset_id="finals-eval",
        students=[dict(student_id=k, class_id=k) for k in "ABC"],
        nodes=[dict(node_id=n) for n in ("N01", "N02", "N03")],
        indicators=[
            dict(indicator_id=k, description=k, theme_id=k[:3])
            for k in ("T03I1", "T00I2", "T01I2", "T02I1")
        ],
        materials=[series[0][1]],
        attempts=[a for a, _ in series],
        quality=dict(formal={}, supplement={}),
    )


def test_star_issues_match_only_the_viewers_formal_diagnosis():
    from knowflow.web.star_progress import star_diagnosis

    data = fixture()
    data["attempts"].reverse()
    result = star_diagnosis(data, "A")
    issues = result["issues"]
    history = result["history"]
    assert history["formal"]["quotient"]["category"] == "待核实"
    assert history["formal"]["quotient"]["ids"] == ["E0"]
    assert history["formal"]["quotient"]["paths"] == [
        {"record": "E0", "question": "Q061", "target": "T03I1"}
    ]
    assert history["combined"]["quotient"]["category"] == "持续存在"
    assert history["combined"]["quotient"]["ids"] == ["E0", "S0", "S1", "S2"]
    assert "combined" not in star_diagnosis(data, "B")["history"]
    expected = analyze(data)["formal"]["students"][0]["issues"]
    fields = {"root_indicator", "category", "explanation", "action", "evidence_ids"}
    assert issues == [{key: item[key] for key in fields} for item in expected]
    assert any(i["category"] == "待核实" and i["evidence_ids"] == ["E0"] for i in issues)
    assert star_diagnosis(data, "C")["issues"] == []


def test_star_explains_repeated_formal_items_like_the_report():
    from knowflow.web.star_progress import star_diagnosis

    data = fixture()
    data["attempts"].append(dict(data["attempts"][0], node_id="N01", record_id="Earlier"))
    data["attempts"].reverse()
    expected = analyze(data)["formal"]["students"][0]["issues"]
    issue = next(i for i in expected if i["skill"] == "quotient")
    assert issue["repeat_ids"] == ["E0"]
    star = star_diagnosis(data, "A")
    assert star["history"]["first"]["quotient"]["ids"] == ["Earlier"]
    assert star["history"]["formal"]["quotient"]["ids"] == ["Earlier", "E0"]
    assert [i["explanation"] for i in star["issues"]] == [i["explanation"] for i in expected]


def test_no_lookahead_and_replay(tmp_path):
    data = fixture()
    result = analyze(data)
    formal = result["formal"]
    assert "N03" not in json.dumps(formal)
    assert formal["students"][2]["overall"]["rate"] is None
    data["attempts"].reverse()
    assert analyze(data) == result
    export(result, tmp_path)
    verify(data, tmp_path)
    path = tmp_path / "诊断结果表.csv"
    with path.open(encoding="utf-8-sig") as f:
        rows = list(csv.DictReader(f))
    a = next(r for r in rows if r["学生编号"] == "A")
    assert a["判断类别"] == "待核实" and a["补充记录后的判断类别"] == "持续存在"
    assert all(not r["补充记录后的判断类别"] for r in rows if r["学生编号"] == "B")
    path.write_text("altered", encoding="utf-8")
    with pytest.raises(ValueError):
        verify(data, tmp_path)


@pytest.mark.parametrize(
    ("lines", "scores", "skill", "carried"),
    [
        (["2x-2<x+3，x<5", "-x≤2，x≥2", "2≤x<5"], (1, 0, 0), "quotient", ["Q064P3"]),
        (["2x-2<x+3，x<5", "-x≤2，x≤-2", "x≤-2"], (1, 0, 0), "flip", ["Q064P3"]),
        (["2x-2<x+3，x<5", "-x≤2，x≥-2", "x<5或x≥-2"], (1, 1, 0), "join", []),
        (["2x-2<x+3，x<5", "-x≤2，x≥-2", "-2<x≤5"], (1, 1, 0), "endpoint", []),
    ],
)
def test_set_uses_actual_bounds(lines, scores, skill, carried):
    trace = assess(*sample(lines, scores, "Q064", "T03I2"))
    assert wrong(trace) == {skill} and trace["carried"] == carried


def test_pending_quarantined_superseded_and_ineligible():
    data = fixture()
    for status, decision in [
        ("pending", "unscored"),
        ("scored", "quarantined"),
        ("scored", "superseded"),
    ]:
        row = sample([], student="C", rid=decision)[0]
        row.update(status=status, decision=decision)
        data["attempts"].append(row)
    f = analyze(data)["formal"]
    student = f["students"][-1]
    assert student["quality"]["pending"] == 1
    assert student["overall"]["records"] == 0 and not student["issues"]
    assert f["pairs"][0]["same_items_and_scores"]
    assert f["pairs"][0]["has_prerequisite"]
    assert len(f["comparisons"]) == 1


def test_refuse_wrong_student_and_point():
    from knowflow.diagnosis.finals.pipeline import validate

    data = fixture()
    result = analyze(data)
    result["changes"][0]["evidence_ids"].append("E1")
    with pytest.raises(ValueError):
        validate(result, data)
    result = analyze(data)
    result["formal"]["attempts"][0]["direct"] = []
    with pytest.raises(ValueError):
        validate(result, data)


def test_new_supplement_not_in_baseline():
    data = fixture()
    old = analyze(data)["formal"]
    data["attempts"] = [a for a in data["attempts"] if a["source"] == "formal"]
    assert analyze(data)["formal"] == old
    assert all(not c["after"] for c in analyze(data)["changes"])


def test_numeric_work_and_final_copy_are_separate():
    r, m = sample(["3x-2-x-1", "=2x-3"], key="Q009", main="T01I2")
    r["answer_normalized"] = "2x+3"
    m["answer"] = "2x-3"
    assert wrong(assess(r, m)) == {"copy"}
    r, m = sample(["周长=2×(长+宽)", "C=2(x+1)", "=2x+2"], key="Q006", main="T01I1")
    r["answer_normalized"] = "2x+2"
    m["answer"] = "2x+2厘米"
    assert wrong(assess(r, m)) == {"unit"}


def test_repeated_and_cross_topic_step_one_diagnosis():
    data = fixture()
    row, m = sample(
        ["2x-6-3x-3=4", "-x=13", "x=13"], key="Q055", main="T02I1", rid="Other", node="N01"
    )
    data["materials"].append(m)
    data["attempts"].append(row)
    items = [
        c for c in analyze(data)["changes"] if c["student_id"] == "A" and c["skill"] == "quotient"
    ]
    assert len(items) == 1 and items[0]["loss_indicators"] == ["T02I1", "T03I1"]


def test_nonstandard_input_without_work_not_diagnosed_as_actual_error():
    r, m = sample([], scores=(0,), key="Q041")
    r["answer_normalized"] = "x>-1"
    m["answer"] = "x<-1"
    assert not wrong(assess(r, m))
    r["flags"] = ["answer_review"]
    assert not assess(r, m)["observations"]


@pytest.mark.parametrize("phrase", ["至少14名同学", "至少14人", "x取整数，最少14人"])
def test_equivalent_quantity_units_do_not_create_alert(phrase):
    r, m = sample(["设x人", "18+3x≥60", "x≥14", phrase], (1, 1, 1), "Q052", "T03I3")
    assert all(o["verdict"] == "correct" for o in assess(r, m)["observations"])


def test_reviewable_transfer_and_prerequisite_path():
    data = fixture()
    report = analyze(data)
    row = next(i for i in report["formal"]["students"][0]["issues"] if i["skill"] == "quotient")
    assert row["paths"][0]["indicators"] == ["T00I2", "T03I1"]
    assert row["paths"][0]["point_id"] == "Q061P3"
    assert report["formal"]["students"][0]["by_node"]["N02"]["T03I1"]["score"] == 2
