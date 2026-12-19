"""Synthetic checks for posterior evidence, rule sensitivity and out-of-time tests."""

import csv
import json
from copy import deepcopy

import pytest
from test_finals_diagnosis import fixture

from knowflow.diagnosis.beta import betainc
from knowflow.diagnosis.finals import analyze, export, verify
from knowflow.diagnosis.finals.pipeline import validate
from knowflow.diagnosis.finals.profiles import classify
from knowflow.diagnosis.finals.risk import (
    backtest,
    posterior,
    risk_view,
    sensitivity,
    statistics,
)


def event(node="N01", error=True, weight=1, item="A"):
    return dict(
        node_id=node, verdict="error" if error else "correct", weight=weight, material_id=item
    )


def estimate(view, skill="quotient", sid="A"):
    return next(e for e in view["estimates"] if e["student_id"] == sid and e["skill"] == skill)


def test_posterior_and_missing_observations():
    assert posterior(0, 0) is None
    assert posterior(1, 1)["probability_above_half"] == 0.75
    p = posterior(4, 4)
    assert p["alpha"] == 5 and p["beta"] == 1
    assert p["mean"] == pytest.approx(5 / 6, abs=1e-6)
    assert p["probability_above_half"] == 0.96875
    assert p["interval90"] == pytest.approx([0.05**0.2, 0.95**0.2], abs=1e-6)
    a = posterior(2.5, 0.75)
    b = posterior(2.5, 1.75)
    assert a["mean"] + b["mean"] == pytest.approx(1)
    assert a["probability_above_half"] + b["probability_above_half"] == pytest.approx(1)
    assert betainc(a["alpha"], a["beta"], a["interval90"][0]) == pytest.approx(0.05, abs=0.000002)
    assert posterior(2, 1)["probability_above_half"] == 0.5
    for n, e in [(1, 2), (-1, 0), (1, -0.5), (float("nan"), 0)]:
        with pytest.raises(ValueError):
            posterior(n, e)


def test_review_has_no_risk_and_no_false_stability():
    assert statistics([])["weighted"] is None
    for seq, cat, status in [
        ([], "无法判断", "no_observation"),
        ([("N01", False)], "待核实", "no_error"),
        ([("N01", True)], "待核实", "one_observation"),
        ([("N01", True)] * 2 + [("N02", False)] * 2, "已改正", "corrected"),
    ]:
        assert sensitivity(seq, cat) == dict(status=status, agreement=None, counts={})


def test_grid_has_exact_strict_boundaries_and_default():
    seq = [("N01", v) for v in [True, False, True]]
    assert classify(seq) == "持续存在"
    assert classify(seq, recent=2) == "待核实"
    assert classify(seq, error_percent=70) == "待核实"
    assert classify([("N02", False)] * 2 + [("N02", True)] * 3, error_percent=60) == "待核实"
    assert classify([("N01", True)] * 2, minimum=2) == "持续存在"
    result = sensitivity(seq, "持续存在")
    assert result["counts"] == {"持续存在": 4, "待核实": 14}
    assert result["agreement"] == pytest.approx(4 / 18, abs=1e-6)


def test_both_correct_and_wrong_repeats_discounted_without_changing_real_totals():
    stat = statistics([event(), event("N02", False, 0.5), event("N02", True, 0.25)])
    assert (stat["errors"], stat["opportunities"], stat["distinct_items"]) == (2, 3, 1)
    assert stat["weighted_opportunities"] == 1.75 and stat["weighted_errors"] == 1.25
    assert stat["weighted"]["mean"] == 0.6
    assert stat["equal"]["mean"] == 0.6


def test_no_lookahead_replay_and_correct_only_history(tmp_path):
    data = fixture()
    data["indicators"].append(dict(indicator_id="T03I2", theme_id="T03", description="交集"))
    old = deepcopy(data)
    full = analyze(data)
    assert old == data
    f, c = full["risk"]["formal"], full["risk"]["combined"]
    assert "N03" not in json.dumps(f)
    assert len(f["scenarios"]) == len(c["scenarios"]) == 18
    assert len(f["backtest"]) == 1 and len(c["backtest"]) == 2
    assert f["backtest"][0] == c["backtest"][0]
    assert f["backtest"][0]["weighted"] is None
    assert not estimate(f, "flip")["in_diagnosis"]
    assert estimate(f, "flip")["summary"]["errors"] == 0
    assert estimate(f, "join")["summary"]["weighted"] is None
    e = estimate(c)
    assert [v["weight"] for v in e["evidence"]] == [1, 0.5, 0.25, 0.25]
    assert e["summary"]["opportunities"] == 4 and e["summary"]["weighted_opportunities"] == 2
    assert e["summary"]["weighted"]["mean"] == 0.75
    assert e["by_node"]["N03"]["weighted_opportunities"] == 1
    assert e["repeat_sweep"] == pytest.approx(
        [2 / 3, 2.75 / 3.75, 3.5 / 4.5, 4.25 / 5.25, 5 / 6], abs=1e-6
    )
    export(full, tmp_path)
    verify(data, tmp_path)
    (tmp_path / "formal_risk.json").write_text("{}", encoding="utf-8")
    with pytest.raises(ValueError):
        verify(data, tmp_path)
    data["attempts"] = [r for r in data["attempts"] if r["node_id"] != "N03"]
    assert analyze(data)["risk"]["formal"] == f


def test_supplement_can_resolve_without_discarding_new_correct_evidence():
    d = fixture()
    d["attempts"][0]["process_lines"] = []
    bundle = analyze(d)["risk"]
    assert estimate(bundle["formal"], "flip")["summary"]["equal"] is None
    after = estimate(bundle["combined"], "flip")
    assert after["category"] == "未发现问题" and not after["in_diagnosis"]
    assert after["summary"]["opportunities"] == 3
    assert after["repeat_sweep"][0] is None


def test_holdout_frozen_before_target_node():
    groups = [
        dict(
            student_id="A",
            skill="flip",
            evidence=[event(), event("N02", False, 0.5), event("N02", False, 1, "X")],
        ),
        dict(student_id="B", skill="flip", evidence=[event("N02")]),
    ]
    b = backtest(groups, "N02")
    assert (b["eligible"], b["observed"], b["students"]) == (2, 3, 1)
    assert b["raw"] == 1
    assert b["equal"] == b["weighted"] == pytest.approx(4 / 9, abs=0.000001)
    assert b["repeat_history"] == 0 and b["repeat_weighted"] is None
    groups[0]["evidence"].append(event("N03"))
    b = backtest(groups, "N03")
    assert b["repeat_history"] == 1
    assert b["equal"] == 0.36 and b["weighted"] == pytest.approx((1 - 2 / 4.5) ** 2, abs=0.000001)


def test_peer_history_excludes_self_future_and_other_skills():
    data = [
        dict(student_id="A", skill="flip", evidence=[event(), event("N02", False)]),
        dict(student_id="B", skill="flip", evidence=[event(error=False), event("N03")]),
        dict(student_id="C", skill="other", evidence=[event()]),
    ]
    b = backtest(data, "N02")
    assert b["peer_covered"] == 1
    assert b["peer_only"] == pytest.approx((1 / 3) ** 2, abs=1e-7)
    assert b["peer_equal"] == pytest.approx(((1 + 2 / 3) / 3) ** 2, abs=1e-7)
    assert b["peer_weighted"] == b["peer_equal"]
    alone = backtest(data[:1], "N02")
    assert alone["peer_covered"] == 0
    assert alone["peer_equal"] == alone["equal"]


def test_replay_rejects_tampering_and_duplicates_cannot_inflate_counts():
    d = fixture()
    out = analyze(d)
    view = deepcopy(out["formal"])
    row = view["attempts"][0]
    row["observations"] *= 2
    assert risk_view(view) == out["risk"]["formal"]
    estimate(out["risk"]["combined"])["summary"]["weighted"]["mean"] = 0.1
    with pytest.raises(ValueError):
        validate(out, d)


def test_indirect_suspicion_and_carried_loss_are_not_failure_events():
    from test_finals_diagnosis import sample

    d = fixture()
    tentative, m = sample([], (0,), "Q041", rid="hint", student="B")
    m["answer"] = "x<-3"
    tentative["answer_normalized"] = "x>-3"
    follow, m2 = sample(["2x-6-3x+3=4", "-x=7", "x=-7"], (0, 0, 0), "Q055", "T02I1", rid="follow")
    d["materials"].extend([m, m2])
    d["attempts"].extend([tentative, follow])
    data = analyze(d)["risk"]["formal"]
    assert all(e["record_id"] != "hint" for entry in data["estimates"] for e in entry["evidence"])
    assert estimate(data, "bracket")["summary"]["errors"] == 1
    assert estimate(data, "transfer")["summary"]["errors"] == 0
    assert estimate(data, "transfer")["summary"]["opportunities"] == 2


def test_export_tables_are_aligned_and_keep_integer_official_counts(tmp_path):
    out = analyze(fixture())
    export(out, tmp_path)

    def table(name):
        with (tmp_path / name).open(encoding="utf-8-sig", newline="") as f:
            return list(csv.reader(f))

    for name in ["操作风险对照.csv", "阈值敏感性.csv", "重做权重对照.csv"]:
        header, *rows = table(name)
        assert all(len(r) == len(header) for r in rows)
    assert len(table("操作风险对照.csv")) == len(table("诊断结果表.csv")) == len(out["changes"]) + 1
    assert len(table("阈值敏感性.csv")) == 37
    assert len(table("诊断结果表.csv")[0]) == 8
    for view in out["risk"].values():
        default = next(
            s
            for s in view["scenarios"]
            if (s["minimum"], s["error_percent"], s["recent"]) == (3, 50, 1)
        )
        assert not default["changed"]
        assert sum(default["categories"].values()) == sum(
            i["in_diagnosis"] for i in view["estimates"]
        )
    assert any(c["counts"]["combined"]["opportunities"] == 4 for c in out["changes"])
