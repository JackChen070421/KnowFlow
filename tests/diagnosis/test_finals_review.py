"""No API or competition files needed for model-assisted step triage."""

import json
from copy import deepcopy

import pytest
from test_finals_diagnosis import fixture, sample

from knowflow.diagnosis.finals import analyze
from knowflow.diagnosis.finals.review_model import decide, summary
from knowflow.diagnosis.finals.step_review import build, locate, replay
from knowflow.diagnosis.finals.steps import assess
from knowflow.llm.client import LLMError


class Model:
    provider = "synthetic"
    model = "stub"

    def __init__(self, label="flip|pair|direction|medium", mutate=None):
        self.label = label
        self.calls = []
        self.mutate = mutate

    def complete(self, system, user):
        self.calls.append(user)
        if self.label is None:
            raise LLMError("timeout", "ignored")
        ref = json.loads(user)["ref_id"]
        data = dict(
            kind="issue_labeling",
            ref_id=ref,
            cited_ids=[ref],
            issue_labels=[dict(issue_id=ref, type="procedure_gap", rationale=self.label)],
        )
        if self.mutate:
            self.mutate(data)
        return json.dumps(data)


def unseen():
    data = fixture()
    data["materials"][0]["rubric"][-1]["label"] = "系数化为1，写出解集"
    for r in data["attempts"]:
        r["process_lines"] = ["-7t>21", "t>-3"]
    return data


@pytest.mark.parametrize(
    ("lines", "label", "expected"),
    [
        (["-7t>21", "t>-3"], "系数化为1", "neg_keep_exact"),
        (["-7t>21", "t<3"], "系数化为1", "neg_reverse_opposite"),
        (["-7t=21", "t=3"], "系数化为1", "neg_equation_opposite"),
        (["7t>21", "t<3"], "求出解集", "pos_reverse_exact"),
        (["2t+1>7", "2t>8"], "移项", "move_same_sign"),
        (["-7t>21", "t<-3"], "系数化为1", None),
        (["-7t>21", "u>-3"], "系数化为1", None),
        (["-7t>21", "t≥-3"], "系数化为1", None),
        (["-7t>21", "t>3"], "系数化为1", None),
        (["-7t>21", "t>-3"], "仅考察去括号", None),
        (["-7t>21", "t>-3", "-7t>21", "t>-3"], "系数化为1", None),
    ],
)
def test_independent_check(lines, label, expected):
    r, m = sample(lines)
    m["rubric"][-1]["label"] = label
    row = assess(r, m)
    key, span, _ = locate(row, r, m, "Q061P3")
    assert key == expected
    if expected:
        assert span == [1, 2]


def test_routing_dedup_contract_and_replay():
    d = unseen()
    r = analyze(d)
    previous = deepcopy(r)
    model = Model()
    review = build(d, r, model)
    assert review["rows"] and all(q["route"] == "candidate" for q in review["rows"])
    assert len(model.calls) == 1 and r == previous
    assert all(
        s not in model.calls[0] for s in ("-7t", "Q061", "N03", "21", "E0", "S2", "finals-eval")
    )
    assert replay(d, r, review) == review
    assert all(q["history_n"] == 0 and q["risk_mean"] is None for q in review["rows"])
    for field, value in [
        ("record_id", "unseen"),
        ("lines", [8, 9]),
        ("point_id", "Q061P1"),
        ("history_n", 4),
    ]:
        changed = deepcopy(review)
        changed["rows"][0][field] = value
        with pytest.raises(ValueError):
            replay(d, r, changed)
    review["decisions"]["neg_keep_exact"]["skill"] = "quotient"
    with pytest.raises(ValueError):
        replay(d, r, review)


@pytest.mark.parametrize(
    ("label", "route"),
    [
        ("flip|pair|direction|low", "low"),
        ("quotient|pair|sign|high", "invalid"),
        ("flip|whole|direction|high", "invalid"),
        ("flip|pair|direction|high|Q999", "invalid"),
        (None, "unavailable"),
    ],
)
def test_fail_closed(label, route):
    data = unseen()
    result = build(data, analyze(data), Model(label))
    assert all(r["route"] == route and r["skill"] is None for r in result["rows"])


def test_no_calls_on_conflicts_no_work_or_known_steps():
    data = unseen()
    for i, r in enumerate(data["attempts"]):
        if not i:
            r["flags"] = ["answer_review"]
        else:
            r["process_lines"] = []
    m = Model()
    review = build(data, analyze(data), m)
    assert {r["route"] for r in review["rows"]} == {"no_process", "conflict"}
    normal = fixture()
    assert not build(normal, analyze(normal), m)["rows"]
    assert not m.calls


def test_reject_invalid_metadata_and_foreign_text():
    for f in (
        lambda v: v.update(cited_ids=["Q123"]),
        lambda v: v.update(text="修改分数"),
        lambda v: v["issue_labels"].append(v["issue_labels"][0]),
        lambda v: v.update(ref_id="IS-001-11"),
    ):
        assert decide("neg_keep_exact", Model(mutate=f))["state"] == "invalid"
    with pytest.raises(ValueError):
        summary("ignored|student_input")


def test_only_closed_summary_no_raw_lines():
    r, m = sample(["3n+2", "3n+2"], (1, 0, 0), "Q011", "T01I3")
    m["rubric"][-1]["label"] = "解释倍数关系"
    row = assess(r, m)
    key, span, _ = locate(row, r, m, "Q011P3")
    assert key == "general_prior" and span == [1, 2]
    assert decide(key, Model("explain|whole|dependency|medium"))["state"] == "valid"
    r["process_lines"].append("已说明是倍数")
    assert locate(row, r, m, "Q011P3")[0] is None


@pytest.mark.parametrize(
    ("family", "work", "solution", "expected"),
    [
        ("system_prior", ["消元"], "x=5，y=2", ("question", [True, True], [])),
        ("system_prior", ["消元"], "y=-2，x=5", ("question", [False, False], [])),
        ("system_prior", ["消元"], "x=5，x=2", None),
        ("system_prior", ["消元"], "x=5，y=2或负值", None),
        ("application_prior", ["x+y=7，x-y=3", "x=4，y=3"], "", ("written", [True, False], [1, 2])),
        ("application_prior", ["x+y=7，x-y=3", "x=4，y=3", "x=5，y=2"], "", None),
        (
            "application_prior",
            ["x+y=7，x-y=3", "x=5，y=2"],
            "其它",
            ("written", [True, True], [1, 2]),
        ),
        ("general_prior", ["(n-2)+n+(n+2)", "=3n+1"], "", ("simplification", [False], [1, 2])),
        ("general_prior", ["(n-2)+n+(n+2)", "=3n"], "", ("simplification", [True], [1, 2])),
        ("general_prior", ["(n-2)-n-(n+2)", "=n"], "", None),
        ("general_prior", ["3(n-2)+n", "=3n"], "", None),
        ("general_prior", ["(n-2)+n", "=3n/0"], "", None),
    ],
)
def test_local_recheck(family, work, solution, expected):
    from knowflow.diagnosis.finals.crosscheck import crosscheck

    r, m = sample(work)
    m["content"] = "解方程组：x+y=7，x-y=3。"
    r["answer_normalized"] = solution
    actual = crosscheck(family, r, m)
    assert actual == (
        None if expected is None else dict(basis=expected[0], passed=expected[1], lines=expected[2])
    )


def test_offline_persistence_and_tamper(tmp_path):
    from knowflow.diagnosis.finals.review_report import save, verify_review

    d = unseen()
    result = analyze(d)
    for client in [None, Model()]:
        view = build(d, result, client)
        save(tmp_path, view, result)
        assert verify_review(tmp_path, d, result) == view
        assert "-7t" not in "".join(p.read_text(encoding="utf8") for p in tmp_path.iterdir())
        sheet = tmp_path / "教师独立复核模板.csv"
        assert "方向" not in sheet.read_text(encoding="utf8")
        sheet.write_text("changed", encoding="utf8")
        with pytest.raises(ValueError):
            verify_review(tmp_path, d, result)


def test_candidate_history_never_includes_same_or_future_node():
    d = unseen()
    actual = d["attempts"][0]
    actual["node_id"] = "N01"
    actual["process_lines"] = ["3-2x+2≥9", "-2x≥4", "x≥-2"]
    result = analyze(d)
    review = build(d, result, Model())
    a = [q for q in review["rows"] if q["student_id"] == "A"]
    assert len(a) == 3
    assert all(
        q["node_id"] == "N03" and q["history_n"] == 1 and q["risk_mean"] == pytest.approx(2 / 3)
        for q in a
    )
    assert all(q["history_n"] == 0 for q in review["rows"] if q["student_id"] == "B")
    other = deepcopy(review)
    other["dataset_id"] = "finals-public"
    with pytest.raises(ValueError):
        replay(d, result, other)


def test_full_process_anchor_low_and_local_only_crosscheck():
    from knowflow.diagnosis.finals.review_report import sheet

    d = fixture()
    rec, mat = sample(["方程：2y=12", "y=6", "x=9-6=3"], (0, 0, 0), "Q028", "T02I2", rid="test")
    rec["answer_normalized"] = "x=3，y=6"
    mat["content"] = "解：x+y=9，x-y=3"
    mat["rubric"][-1]["label"] = "核验两个解"
    d["indicators"].append(dict(indicator_id="T02I2", description="测试", theme_id="T02"))
    d["attempts"].append(rec)
    d["materials"].append(mat)
    result = analyze(d)
    m = Model("check_system|whole|dependency|low")
    review = build(d, result, m)
    assert len(m.calls) == 1 and "x+y" not in m.calls[0] and "y=6" not in m.calls[0]
    q = next(q for q in review["rows"] if q["point_id"] == "Q028P3")
    assert q["crosscheck"]["passed"] == [True, False] and q["lines"] == [1, 3]
    assert q["route"] == "low" and q["risk_mean"] is None and q["skill"] is None
    assert "满足 1/2 条方程" in sheet(review).decode("utf-8-sig")
    other = deepcopy(review)
    next(q for q in other["rows"] if q["point_id"] == "Q028P3")["crosscheck"]["passed"] = [
        True,
        True,
    ]
    with pytest.raises(ValueError):
        replay(d, result, other)


@pytest.mark.parametrize("payload", ['{"kind":{},"kind":{}}', "{}", "not json", "[]", "x" * 1801])
def test_untrusted_response_is_not_repaired(payload):
    from knowflow.diagnosis.finals.review_model import parse_response

    with pytest.raises(ValueError):
        parse_response("neg_keep_exact", payload)


def test_abstain_and_no_teacher_inference():
    model = Model(
        "unknown|none|unclear|low",
        mutate=lambda v: v["issue_labels"][0].update(type="insufficient_evidence"),
    )
    data = unseen()
    review = build(data, analyze(data), model)
    assert all(r["route"] == "abstain" and r["skill"] is None for r in review["rows"])
