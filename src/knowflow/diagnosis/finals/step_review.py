"""Local evidence gate for unresolved rubric points. Never changes official diagnoses."""

import re
from fractions import Fraction

from knowflow.io import finals

from .algebra import DIRECTION, line_text
from .crosscheck import crosscheck, finding
from .review_model import PATTERNS, checked, decide, prompt_digest, validator
from .risk import statistics

# Accept complete, neighbouring lines only. A sub-expression in a check or a
# system of equations is not evidence of a one-variable transformation.
_RELATION = re.compile(r"([+-]?\d{0,7})([a-z])([+-]\d{1,7})?([=<>≤≥])([+-]?\d{1,7}(?:/\d{1,7})?)")
_VERIFY = re.compile("检验|验算|代回|代入原|成立|验证|核对|符合|满足|左右两边|左边|右边|等于右")
_TERMINAL = (
    ("application", "票价|实际意义|应用.*核验", _VERIFY),
    ("system", "两个解|方程组.*核验|回代.*核验", _VERIFY),
    ("general", "倍数|无关|一般性", re.compile("倍数|整数|整除|无关|任意|不含|恒为")),
    ("integer", "取整|实际.*结论", re.compile("取整|整数|最多|至少|至多|人|件")),
    ("solution", "核对|求解.*检验|验根", _VERIFY),
)

ROUTES = {
    "conflict": ("评分或作答信息需核对", "先核对原答、版本与评分，暂停错因推断。"),
    "no_process": ("缺少可核对的过程", "保留原分数，请补写关键步骤或安排一道不同题目的补测。"),
    "unsupported": ("暂不能定位独立操作", "回看等价解法与评分要求，必要时补问。"),
    "ambiguous": ("存在多种解释或已有核验标志", "人工检查上下文，避免重复计错。"),
    "offline": ("模型未启用", "按评分点人工核查。"),
    "invalid": ("模型格式、引用或数学依据不一致", "丢弃返回内容，人工核对。"),
    "unavailable": ("接口不可用", "保留规则结果，转人工复核。"),
    "abstain": ("模型未提出可靠方向", "请核对实际解法。"),
    "low": ("模型把握低", "暂不采用标签，人工核对。"),
}
SKILL_NAMES = {
    "flip": "负系数与不等号方向",
    "positive": "正系数与不等号方向",
    "quotient": "商的符号",
    "transfer": "移项符号",
    "check_system": "方程组验解",
    "check_model": "实际条件核验",
    "check": "原式检验",
    "explain": "一般性说明",
    "meaning": "实际取值说明",
}
REASONS = {
    "direction": "相邻两式的边界一致，除数符号与不等号变化不相符。",
    "sign": "按前式复算，商的绝对值相同，符号相反。",
    "movement": "两行间常数移至另一侧，所得值符合保留原符号的情形。",
    "dependency": "前面已有明确错误，末项未见明确说明或核验标志，可能与前错相关。",
    "omission": "未检出明确的说明或核验标志，可能使用了其他写法。",
}
ACTIONS = {
    "flip": "请说明除数的正负，再用一个满足原式的数检验方向。",
    "positive": "请比较同除正数前后的方向，并代入一个数检查。",
    "quotient": "单独计算这一步的商，再乘回除数核对。",
    "transfer": "在两边同时减去同一项，比较新式的常数。",
    "check_system": "请把得到的解分别代回两条原方程。",
    "check_model": "请对应实际对象，把结果代回原题的各项条件。",
    "explain": "请从化简式出发，解释为什么结论对允许的取值都成立。",
    "meaning": "请补充实际取值范围，说明是否需要取整。",
    "check": "请把结果代回原式，说明是否成立。",
}


def _read(s):
    s = re.sub(r"^(?:⇒|→|两边同除后得|从而|可得)", "", line_text(s)).rstrip("。")
    m = _RELATION.fullmatch(s)
    if not m:
        return None
    c, x, k, op, rhs = m.groups()
    try:
        return (int(c + "1" if c in ("", "+", "-") else c), x, int(k or 0), op, Fraction(rhs))
    except (ZeroDivisionError, ValueError):
        return None


def _pair(a, b, label):
    if not a or not b:
        return None
    c, x, k, op, v = a
    d, y, h, last, w = b
    if x != y or not c or h or last not in (op, DIRECTION[op]):
        return None
    if k and "移项" in label and c == d and op == last and w == v + k:
        return "move_same_sign"
    if k or d != 1 or c == 1 or not re.search("系数化|除以|求解|求出解|解不等式|求出.*值", label):
        return None
    expected = v / c
    if op != "=" and expected == w:
        if c < 0 and op == last:
            return "neg_keep_exact"
        if c > 0 and op != last:
            return "pos_reverse_exact"
    if c < 0 and expected and expected == -w and last == DIRECTION[op]:
        return "neg_equation_opposite" if op == "=" else "neg_reverse_opposite"
    return None


def _prior(row, mat, point):
    ids = [p["point_id"] for p in mat["rubric"]]
    preceding = set(ids[: ids.index(point)])
    return sorted(
        {
            o["skill"]
            for o in row["observations"]
            if o["verdict"] == "error" and o["point_id"] in preceding
        }
    )


def locate(row, rec, mat, point):
    """Return only a vocabulary key across the LLM boundary. Lines stay local."""
    if {"answer_review", "missing_answer"} & set(row["flags"]):
        return None, [], "conflict"
    lines = rec["process_lines"]
    if not lines or "missing_process" in row["flags"]:
        return None, [], "no_process"
    label = next(p["label"] for p in mat["rubric"] if p["point_id"] == point)
    parsed = [_read(x) for x in lines]
    pairs = [
        (key, [i, i + 1])
        for i, (a, b) in enumerate(zip(parsed, parsed[1:], strict=False), 1)
        if (key := _pair(a, b, label))
    ]
    if len(pairs) > 1:
        return None, [], "ambiguous"
    if pairs:
        key, span = pairs[0]
        skill = PATTERNS[key].skill
        if (
            skill not in row["operations"]
            or row["operations"][skill] in {"correct", "error"}
            or any(o["line"] == span[1] and o["verdict"] == "error" for o in row["observations"])
        ):
            return None, span, "ambiguous"
        return key, span, None
    text = " ".join(line_text(x) for x in lines)
    for family, pattern, markers in _TERMINAL:
        if not re.search(pattern, label):
            continue
        span = [1, len(lines)]
        key = family + ("_prior" if _prior(row, mat, point) else "_only")
        skill = PATTERNS[key].skill
        if (
            skill not in row["operations"]
            or row["operations"][skill] in {"correct", "error"}
            or markers.search(text)
            or not re.search(r"[=<>≥≤+×÷-]", text)
        ):
            return None, span, "ambiguous"
        return key, span, None
    return None, [], "unsupported"


def review_notes(row, rec, mat):
    """Derive the same local findings for each authorized evidence view."""
    notes = {}
    for point in row["review"]:
        key, _, reason = locate(row, rec, mat, point)
        note = finding(reason, key, rec, mat, crosscheck(key, rec, mat))
        if note:
            notes[point] = note
    return notes


def _attach(q, decision, risk):
    key = q["pattern"]
    q.update(
        skill=None, confidence=None, history_n=0, risk_mean=None, risk_low=None, risk_high=None
    )
    if decision:
        checked(key, decision)
        if decision["state"] != "valid":
            q["route"] = decision["state"]
        elif decision["confidence"] == "low":
            q["route"] = "low"
            q["confidence"] = "low"
        else:
            skill = decision["skill"]
            q.update(
                route="candidate",
                skill=skill,
                confidence=decision["confidence"],
                reason=REASONS[decision["reason"]],
                action=ACTIONS[skill],
            )
            if q["prior_skills"]:
                q["action"] = "先纠正前一步，再独立核查。" + q["action"]
            # Only previous nodes, never the current point, a later test, or an LLM label.
            events = risk.get((q["student_id"], skill), [])
            prior = statistics([e for e in events if e["node_id"] < q["node_id"]])
            if post := prior["weighted"]:
                q.update(
                    history_n=prior["opportunities"],
                    risk_mean=post["mean"],
                    risk_low=post["interval90"][0],
                    risk_high=post["interval90"][1],
                )
            return
    q["reason"], q["action"] = ROUTES[q["route"]]
    if q["route"] == "low":
        q["reason"] = "低把握，仅供人工排查。" + REASONS[decision["reason"]]
        q["action"] = "人工核查，不自动采纳。" + ACTIONS[decision["skill"]]


def _run(data, result, provider, model, resolve):
    rows = []
    decisions = {}
    catalog = {m["material_id"]: m for m in data["materials"]}
    for snapshot, stage in (("formal", "formal"), ("combined", "supplement")):
        records = {r["record_id"]: r for r in finals.records(data, stage=stage)}
        risk = {
            (e["student_id"], e["skill"]): e["evidence"]
            for e in result["risk"][snapshot]["estimates"]
        }
        view = result[snapshot]
        if view["dataset_id"] != data["dataset_id"]:
            raise ValueError("cross-batch review")
        for row in view["attempts"]:
            if row["record_id"] not in records:
                continue
            rec = records[row["record_id"]]
            mat = catalog[row["material_id"]]
            for point in row["review"]:
                key, span, route = locate(row, rec, mat, point)
                if key and key not in decisions and resolve:
                    decisions[key] = resolve(key)
                q = dict(
                    stage=stage,
                    node_id=row["node_id"],
                    student_id=row["student_id"],
                    record_id=row["record_id"],
                    material_id=row["material_id"],
                    point_id=point,
                    source_row=rec.get("source_row"),
                    lines=span,
                    pattern=key,
                    crosscheck=crosscheck(key, rec, mat),
                    route=route or "offline",
                    prior_skills=_prior(row, mat, point),
                    direct=row["direct"].copy(),
                    hints=sorted(
                        {
                            o["skill"]
                            for o in row["observations"]
                            if o["verdict"] == "indirect" and o["point_id"] == point
                        }
                    ),
                )
                _attach(q, decisions.get(key), risk)
                if proof := q["crosscheck"]:
                    if proof["basis"] == "written" and all(proof["passed"]):
                        q["action"] = "先核对题意、对象与系数，再用正确方程组单独考查验算。"
                    elif proof["basis"] == "simplification" and not proof["passed"][0]:
                        q["action"] = "先重新合并同类项，再给出正确中间式，请学生独立说明一般性。"
                    elif not all(proof["passed"]):
                        which = "、".join(
                            str(i) for i, ok in enumerate(proof["passed"], 1) if not ok
                        )
                        q["action"] = (
                            f"回看第{which}条方程的代入结果。给出正确中间值，再请学生独立验算。"
                        )
                q["finding"] = finding(route, key, rec, mat, q["crosscheck"])
                if q["finding"] and not resolve:
                    q["reason"] = q["finding"]["reason"]
                    q["action"] = q["finding"]["action"]
                rows.append(q)
    obj = dict(
        version="1.1.0",
        dataset_id=data["dataset_id"],
        provider=provider,
        model=model,
        prompt_digest=prompt_digest(),
        decisions=decisions,
        rows=rows,
    )
    if not validator("finals/step_review").is_valid(obj):
        raise ValueError("invalid step review")
    return obj


def build(data, result, client=None):
    if client is None:
        return _run(data, result, "offline", "offline", None)
    return _run(data, result, client.provider, client.model, lambda k: decide(k, client))


def replay(data, result, review):
    if not validator("finals/step_review").is_valid(review):
        raise ValueError("invalid step review cache")

    def lookup(k):
        if k not in review["decisions"]:
            raise ValueError("missing pattern decision")
        return review["decisions"][k]

    expected = _run(
        data,
        result,
        review["provider"],
        review["model"],
        None if review["provider"] == "offline" else lookup,
    )
    if expected != review:
        raise ValueError("evidence, prompt or decision changed")
    return expected
