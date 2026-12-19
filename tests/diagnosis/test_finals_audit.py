"""Synthetic item coverage and metamorphic checks. No competition data."""

import csv
from copy import deepcopy
from io import StringIO

import pytest
from test_finals_diagnosis import fixture, sample, wrong

from knowflow.diagnosis.finals import analyze
from knowflow.diagnosis.finals.catalog import PLAN
from knowflow.diagnosis.finals.pipeline import files, validate
from knowflow.diagnosis.finals.skills import SKILLS
from knowflow.diagnosis.finals.steps import assess


def test_catalog_is_exhaustive():
    assert set(PLAN) == {f"Q{i:03}" for i in range(1, 77)}
    for skills in PLAN.values():
        assert set(skills) <= SKILLS.keys()


@pytest.mark.parametrize(
    "key,expr,first,skill",
    [
        ("Q022", "4(x-2)=2x+8", "4x-8=2x+8", "distribute"),
        ("Q062", "3(x+2)-5x>4", "3x+6-5x>4", "distribute"),
        ("Q043", "-4x+7<11", "-4x<11-7", "transfer"),
        ("Q040", "2x-5≤7", "2x≤12", "transfer"),
    ],
)
def test_correct_first_step_even_if_later_lost(key, expr, first, skill):
    r, m = sample(["（1）因此，" + first, "暂不求解"], (1, 0, 0), key)
    m["content"] = "解下式：" + expr + "。"
    a = assess(r, m)
    assert a["operations"][skill] == "correct"
    assert a["observations"][0]["line"] == 1
    r["process_lines"] = ["略"]
    assert assess(r, m)["operations"][skill] == "unobserved"


@pytest.mark.parametrize("prefix", ["1. ", "（1）", "(1)", "①", "第一步：", "1、"])
def test_normalization_keeps_lines(prefix):
    rec, mat = sample([prefix + "3-2x+2≥9", "（2）移项得：-2x≥4", "③∴ x≥-2"])
    trace = assess(rec, mat)
    assert wrong(trace) == {"flip"}
    assert next(o["line"] for o in trace["observations"] if o["skill"] == "flip") == 3


@pytest.mark.parametrize(
    "key,expected,answer,skill",
    [
        ("Q005", "4a+8", "4a+2", "distribute"),
        ("Q067", "-1", "-5", "minus"),
        ("Q068", "5", "0", "minus"),
        ("Q004", "2x+3", "?", "combine"),
        ("Q012", "3x-2", "x", "combine"),
        ("Q017", "3x²y", "3", "combine"),
    ],
)
def test_result_cannot_prove_specific_misconception(key, expected, answer, skill):
    r, m = sample([], (0,), key)
    m["answer"] = expected
    r["answer_normalized"] = answer
    row = assess(r, m)
    assert not row["direct"] and row["review"]
    assert row["operations"].get(skill) != "error"


def test_explicit_and_hypothetical_evidence():
    r, m = sample([], (0,), "Q005")
    m.update(content="4(a+2)=", answer="4a+8")
    r["answer_normalized"] = "4a+2"
    assert assess(r, m)["operations"]["distribute"] == "indirect"
    r["answer_normalized"] = "8"
    assert assess(r, m)["operations"]["distribute"] == "unresolved"


def test_repeat_chain_and_counts_including_when_problem_disappears():
    d = fixture()
    row = d["attempts"][0]
    prev = deepcopy(row)
    prev.update(node_id="N01", record_id="PREV")
    d["attempts"].append(prev)
    out = analyze(d)
    record = next(r for r in out["formal"]["attempts"] if r["record_id"] == "E0")
    assert record["repeat_of"] == "PREV"
    assert not row["flags"]
    issue = next(i for i in out["formal"]["students"][0]["issues"] if i["skill"] == "quotient")
    assert issue["repeat_ids"] == ["E0"] and issue["distinct_items"] == 1
    c = next(i for i in out["changes"] if i["student_id"] == "A" and i["skill"] == "quotient")
    assert c["counts"]["supplement"] == dict(opportunities=3, errors=3)
    assert "新增" in c["explanation_after"]
    assert len(list(csv.reader(StringIO(files(out)["诊断结果表.csv"].decode("utf-8-sig"))))[0]) == 8
    record["repeat_of"] = "E1"
    with pytest.raises(ValueError):
        validate(out, d)


def test_no_inference_from_arbitrary_text():
    for k, skills in PLAN.items():
        r, m = sample(["未写过程"], (1, 1, 1), k)
        assert all(o["verdict"] != "correct" for o in assess(r, m)["observations"]), skills


def test_one_step_may_show_two_independent_operations():
    r, m = sample(["2x-6-3x+3=4", "-x=7", "x=-7"], (0, 0, 0), "Q055", "T02I1")
    a = assess(r, m)
    assert a["operations"]["distribute"] == "correct"
    assert a["operations"]["bracket"] == "error"
    assert a["operations"]["transfer"] == "correct"
    assert len(a["carried"]) == 2


def test_two_issues_same_point_not_counted_twice():
    row = assess(*sample(["3-2x+2≥9", "-2x≥4", "所以 x≥2"]))
    assert wrong(row) == {"flip", "quotient"}
    assert len(row["direct"]) == 1


def test_last_correct_observation_can_change_time_classification():
    from knowflow.diagnosis.finals.profiles import classify

    history = [("N01", True)] * 3 + [("N02", False), ("N02", True), ("N02", True)]
    assert classify(history) == "持续存在"
    assert classify([*history, ("N02", False)]) == "待核实"


def test_sign_and_own_arithmetic_are_independent():
    r, m = sample(["2x-6-3x-3=4", "-x-9=4", "-x=4-9", "x=5"], (1, 0, 0), "Q055", "T02I1")
    t = assess(r, m)
    assert t["operations"]["quotient"] == "correct"
    assert wrong(t) == {"transfer"}
    assert t["carried"] == ["Q055P3"]


def test_retain_actual_counterevidence_after_all_correct_probe():
    d = fixture()
    d["attempts"][0]["process_lines"] = []
    # Current formal record provides a coverage gap, and the supplement
    # now contains one clearly visible correct direction.
    d["attempts"] = [r for r in d["attempts"] if r["record_id"] in {"E0", "S0"}]
    result = analyze(d)
    c = next(c for c in result["changes"] if c["skill"] == "flip")
    assert (c["before"], c["after"]) == ("无法判断", "未发现问题")
    assert c["counts"]["supplement"] == {"opportunities": 1, "errors": 0}
    assert "新增可观察1次" in c["explanation_after"]
    assert c["added_ids"] == ["S0"]


def test_repeated_same_skill_along_two_branches_uses_one_denominator():
    from knowflow.diagnosis.finals.profiles import observations

    r, m = sample(["-2x>-4，x<2", "3x+3≥2x+1，3x-2x≥1+3，x≥4", "无解"], (1, 0, 0), "Q065", "T03I2")
    m["content"] = "3-2x>-1，3(x+1)≥2x+1"
    a = assess(r, m)
    assert [o["verdict"] for o in a["observations"] if o["skill"] == "transfer"] == [
        "correct",
        "error",
    ]
    assert len(observations([a])["transfer"]) == 1
    assert a["operations"]["transfer"] == "error"


def test_endpoint_and_join_are_distinct():
    r, m = sample([], (0,), "Q045", "T03I2")
    r["answer_normalized"] = "2≤x<7"
    m["answer"] = "2<x<7"
    t = assess(r, m)
    assert t["operations"] == {"join": "correct", "endpoint": "error"}


def test_quarantined_items_cannot_be_the_source_of_a_repeat():
    d = fixture()
    row = deepcopy(d["attempts"][0])
    row.update(node_id="N01", decision="quarantined", record_id="discard")
    d["attempts"].append(row)
    result = analyze(d)
    assert all(r["repeat_of"] is None for r in result["formal"]["attempts"])


def test_reject_unjustified_success_and_wrong_counts():
    d = fixture()
    out = analyze(d)
    out["formal"]["attempts"][0]["operations"]["quotient"] = "correct"
    with pytest.raises(ValueError):
        validate(out, d)
    out = analyze(d)
    out["changes"][0]["counts"]["combined"]["opportunities"] += 1
    with pytest.raises(ValueError):
        validate(out, d)


def test_arithmetic_slip_does_not_imply_a_sign_mistake():
    r, m = sample(["-2x+5≥15", "-2x≥10", "x≤-6"])
    t = assess(r, m)
    assert t["operations"]["flip"] == "correct"
    assert t["operations"]["quotient"] == "unobserved"
    assert not wrong(t)
    assert t["review"] == ["Q061P3"]
