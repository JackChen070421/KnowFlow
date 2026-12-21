import pytest

from knowflow.diagnosis.finals.evaluation import check_output, frequency
from knowflow.io.finals_input import eval_answer, eval_time, score_parts


def test_evaluation_formats():
    assert eval_answer(" Ｘ ＝ 5 ", "Q019") == "5"
    assert eval_answer(" y=4 ", "Q019") != "4"
    assert eval_answer(" a ", "Q003") == "A"
    assert eval_answer("X＜－3", "Q041") == "x<-3"
    assert eval_answer("x²", "Q017") != "x2"
    assert eval_time("2026-03-05T17:21:33Z").day == 6
    assert eval_time("0").hour == 8


def test_evaluation_frequency_distinct_from_persistence():
    assert frequency(1, 1) == frequency(2, 1) == frequency(0, 0) == "记录不足"
    assert frequency(10, 2) == "多次出现"
    assert frequency(4, 1) == "偶尔出现"


def test_never_invent_points():
    assert score_parts(["0", "1", "0"]) == (1, [0, 1, 0])
    assert score_parts(["11"]) == (None, [])
    assert score_parts(["", "0", "1"]) == (None, [])


def test_bad_link_blocked():
    with pytest.raises(ValueError):
        check_output(
            [],
            [["G999", "T00I1", "T00I1", "说明", "记录不足", "G998-H1-Q001", "Q001"]],
            {"Q001"},
            {"T00I1"},
        )


def test_collapsed_scan_and_literal_excerpt():
    from knowflow.io.finals_input import eval_lines, scan_excerpt

    assert eval_lines("2x + 3 = 9 2x = 6 x = 3") == ["2x+3=9", "2x=6", "x=3"]
    assert scan_excerpt("中间式\n另一行\n验算成立", "Q022") == "另一行\n验算成立"


def test_total_only_observation_has_no_official_point_score():
    from knowflow.diagnosis.finals.steps import assess

    mat = dict(
        material_id="Q043",
        indicator_ids=["T03I1"],
        content="解不等式：-2x+3<11。",
        rubric=[dict(point_id=f"Q043P{i}", max_score=1) for i in range(1, 4)],
    )
    rec = dict(
        total_only=True,
        flags=[],
        point_scores=[],
        process_lines=["-2x<8", "x<-4"],
        record_id="test",
        student_id="synthetic",
        node_id="H2",
        score=1,
        max_score=3,
        answer_normalized="x<-4",
    )
    a = assess(rec, mat)
    assert a["direct"] == a["carried"] == a["review"] == []
    assert a["operations"]["flip"] == "error"
    assert a["operations"]["quotient"] == "correct"


def test_simultaneous_sign_change_and_no_credit_for_unknown_step():
    from knowflow.diagnosis.finals.evaluation import crosscheck
    from knowflow.diagnosis.finals.steps import assess

    m = dict(
        material_id="Q057",
        indicator_ids=["T02I1"],
        content="解方程。",
        rubric=[dict(point_id=f"Q057P{i}", max_score=1) for i in range(1, 4)],
    )
    r = dict(
        point_scores=[dict(point_id=f"Q057P{i}", score=int(i < 3)) for i in range(1, 4)],
        flags=[],
        process_lines=["4x+3=2x+9", "6x=12", "x=2"],
        record_id="synthetic",
        student_id="test",
        node_id="N01",
        score=2,
        max_score=3,
        answer_normalized="",
    )
    assert assess(r, m, crosscheck=crosscheck)["operations"]["transfer"] == "error"
    assert not assess(dict(r, flags=["missing_answer"]), m, crosscheck=crosscheck)["direct"]
