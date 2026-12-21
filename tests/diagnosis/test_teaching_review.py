"""Synthetic variations guard against scoring by question number or student identity."""

from knowflow.diagnosis.finals.crosscheck import finding
from knowflow.diagnosis.finals.skills import SKILLS, Skill
from knowflow.diagnosis.finals.teaching import PROBES, route, teaching_plan


def test_conflict_needs_recomputed_equality():
    m = dict(content="某数的3倍再加2等于23，这个数是多少？", answer="7")
    r = dict(answer_normalized="7", flags=["answer_review"], process_lines=[])
    assert finding("conflict", None, r, m, None)["status"] == "score_conflict"
    assert not finding("conflict", None, r, dict(m, content=m["content"].replace("23", "25")), None)
    assert not finding("conflict", None, dict(r, answer_normalized="8"), m, None)


def test_distinguish_written_and_original_models():
    m = dict(content="笼中鸡和兔共8只，共有22只脚。鸡和兔各有多少只？")
    r = dict(
        process_lines=["设鸡有x只，兔有y只", "x+y=8，4x+2y=22", "x=3，y=5"],
        answer_normalized="鸡3只，兔5只",
    )
    proof = dict(basis="written", passed=[True, True], lines=[2, 3])
    f = finding("offline", "application_prior", r, m, proof)
    assert f["conditions"] == [True, False] and f["status"] == "model_mismatch"
    assert not finding(
        "offline",
        "application_prior",
        dict(r, process_lines=["设兔有x只，鸡有y只", *r["process_lines"][1:]]),
        m,
        proof,
    )
    assert not finding("offline", "application_only", r, m, proof)
    assert not finding("offline", "application_prior", r, m, None)


def test_written_model_and_final_answer_must_be_checked_separately():
    from knowflow.diagnosis.finals.crosscheck import crosscheck

    m = dict(
        content="购买两张成人票和一张学生票共95元，一张成人票和两张学生票共85元。成人票、学生票的单价各是多少元？"
    )
    r = dict(
        process_lines=["设成人票x元，学生票y元", "2x+y=95，x+2y=85", "x=30，y=35"],
        answer_normalized="成人票30元，学生票35元",
    )
    proof = crosscheck("application_prior", r, m)
    result = finding("offline", "application_prior", r, m, proof)
    assert result["conditions"] == [True, False] and result["status"] == "calculation_mismatch"
    assert not finding(
        "offline", "application_prior", dict(r, answer_normalized="另一个结果"), m, proof
    )
    r["process_lines"][1] = "2x+y=90，x+2y=85"
    assert not finding("offline", "application_prior", r, m, crosscheck("application_prior", r, m))


def test_prerequisite_step_and_question_must_match():
    assert not route("T02I1", "T03I2", "Q064P3")
    assert route("T02I1", "T03I2", "Q065P1") == ["T02I1", "T03I1", "T03I2"]
    assert not route("T01I2", "T02I2", "Q059P1")
    assert route("T01I2", "T02I2", "Q059P2") == ["T01I2", "T02I1", "T02I2"]


def test_all_authored_prompts_are_separate_from_solutions():
    for k, p in PROBES.items():
        spec = SKILLS.get(k) or Skill(p["root"], "待核查", "")
        _, plan = teaching_plan(k, spec, "无法判断", {}, set(), [], [])
        assert p["root"] == spec.root
        assert plan["hints"] == p["hints"]
        assert set(plan["probe"]) == {"id", "prompt", "source", "basis"}
        assert plan["probe"]["prompt"] == p["prompt"]
        assert p["solution"] not in str(plan)
        assert p["check"] not in str(plan)


def test_review_of_single_variable_task_does_not_assign_system():
    bank = {q: dict(kind="question", indicator_ids=["T02I3"]) for q in ("Q027", "Q033", "Q034")}
    materials, plan = teaching_plan(
        "review.Q027.1",
        Skill("T02I3", "核对", "Q027"),
        "无法判断",
        bank,
        {"Q027"},
        [],
        [{"material_id": "Q027"}],
    )
    assert materials == ["Q027"] and plan["probe"]["id"] == "KF-review.Q027.1"
    assert plan["reused"] == materials
