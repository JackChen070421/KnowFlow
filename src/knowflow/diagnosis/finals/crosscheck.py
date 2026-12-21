"""Small exact local cross-checks. Never send numbers or original expressions to the model."""

import re
from fractions import Fraction

from .algebra import compact, line_text, vector

_NUM = r"[+-]?\d{1,7}(?:/\d{1,7})?"
_TERM = r"\d{0,7}[xy]"
_EQUATION = re.compile(rf"([+-]?{_TERM}[+-]{_TERM})=({_NUM})")
_ASSIGN = re.compile(rf"([xy])=({_NUM})[,，;]([xy])=({_NUM})")


def _system(text):
    parts = re.split("[,，;]", text.rstrip("。"))
    if len(parts) != 2:
        return None
    result = []
    for part in parts:
        match = _EQUATION.fullmatch(part)
        if not match or not {"x", "y"} <= set(match[1]):
            return None
        terms = vector(match[1])
        if not terms or not terms[0] or not terms[2]:
            return None
        result.append((terms[0], terms[2], Fraction(match[2])))
    return result


def _assignment(text):
    match = _ASSIGN.fullmatch(text.rstrip("。"))
    if match and match[1] != match[3]:
        return {match[1]: Fraction(match[2]), match[3]: Fraction(match[4])}
    return None


def _substitution(family, lines, rec, mat):
    if family == "system":
        source = compact(mat["content"]).rsplit(":", 1)[-1]
        eqs = _system(source)
        answer = _assignment(compact(rec["answer_normalized"]))
        numbers = []
        basis = "question"
    else:
        systems = [(i, eqs) for i, s in enumerate(lines, 1) if (eqs := _system(s))]
        values = [(i, v) for i, s in enumerate(lines, 1) if (v := _assignment(s))]
        if len(systems) != 1 or len(values) != 1 or systems[0][0] >= values[0][0]:
            return None
        start, eqs = systems[0]
        end, answer = values[0]
        numbers = [start, end]
        basis = "written"
    if eqs and answer:
        passed = [a * answer["x"] + b * answer["y"] == value for a, b, value in eqs]
        return dict(basis=basis, passed=passed, lines=numbers)
    return None


def _simplification(lines):
    # Only additive groups: a factor or minus before brackets changes their meaning.
    if len(lines) != 2:
        return None
    left, right = (s.rstrip("。") for s in lines)
    if not re.fullmatch(r"(?:n|\(n[+-]\d{1,7}\))(?:\+(?:n|\(n[+-]\d{1,7}\)))+", left):
        return None
    if not re.fullmatch(r"=[n0-9+-]+", right):
        return None
    a, b = vector(left.replace("(", "").replace(")", "")), vector(right[1:])
    if a and b:
        return dict(basis="simplification", passed=[a == b], lines=[1, 2])
    return None


def crosscheck(key, rec, mat):
    if not key:
        return None
    family = key.split("_", 1)[0]
    lines = [line_text(s) for s in rec["process_lines"]]
    try:
        if family in {"system", "application"}:
            return _substitution(family, lines, rec, mat)
        if family == "general":
            return _simplification(lines)
    except (ValueError, ZeroDivisionError):
        return None
    return None


def describe(check):
    if check is None:
        return ""
    values = check["passed"]
    match check["basis"]:
        case "question":
            return f"将最终答案代回原题，满足 {sum(values)}/{len(values)} 条方程。"
        case "written":
            first, last = check["lines"]
            return f"将第{last}行的值代回第{first}行自列式，满足 {sum(values)}/{len(values)} 条。"
        case "simplification":
            return "前后两式等价。" if values[0] else "前后两式不恒等。"
    raise ValueError("unknown crosscheck basis")


def _context_check(rec, mat, proof):
    """Independently check both physical constraints, never infer x/y from their order."""
    text = compact(mat["content"]).rstrip("?？。")
    # Anchor the two stated constraints. Require explicit object names and counts.
    count = r"(\d{1,7})"
    separator = r"[，,]"
    adult, student = "张成人票", "张学生票"
    tickets = re.fullmatch(
        rf"(?:购买|买)?两{adult}和一{student}共{count}元{separator}"
        rf"一{adult}和两{student}共{count}元[。.]成人票[、,，]学生票的单价各是多少元",
        text,
    )
    animals = re.fullmatch(
        rf"(?:笼中|笼子里)鸡和兔共{count}只{separator}共有{count}只脚[。.]鸡和兔各有多少只", text
    )
    if not (tickets or animals) or proof["basis"] != "written":
        return None
    a, b = map(int, (tickets or animals).groups())
    lines = [line_text(s) for s in rec["process_lines"]]
    start, end = proof["lines"]
    variables = "".join(lines[: start - 1])
    labels = r"成人票[^xy]*x[^xy]*学生票[^xy]*y" if tickets else r"鸡[^xy]*x[^xy]*兔[^xy]*y"
    if not re.search(labels, variables):
        return None
    answer = _assignment(lines[end - 1])
    supplied = compact(rec["answer_normalized"]).rstrip("。")
    pattern = (
        r"成人票(\d{1,7})元[，,]学生票(\d{1,7})元"
        if tickets
        else r"鸡(\d{1,7})只[，,]兔(\d{1,7})只"
    )
    submitted = re.fullmatch(pattern, supplied)
    if (
        not submitted
        or not answer
        or tuple(map(int, submitted.groups())) != (answer["x"], answer["y"])
    ):
        return None
    x, y = answer["x"], answer["y"]
    original = [2 * x + y == a, x + 2 * y == b] if tickets else [x + y == a, 2 * x + 4 * y == b]
    constraints = ("第一笔总价", "第二笔总价") if tickets else ("总只数", "脚数")
    failed = "、".join(k for k, ok in zip(constraints, original, strict=True) if not ok)
    if not failed:
        return None
    written = proof["passed"]
    expected = [(2, 1, a), (1, 2, b)] if tickets else [(1, 1, a), (2, 4, b)]
    equations = _system(lines[start - 1])
    if not equations:
        return None
    same_model = sorted(equations) == sorted(expected)
    if all(written) and not same_model:
        status, first = "model_mismatch", "先纠正列式。"
    elif not all(written) and same_model:
        status, first = "calculation_mismatch", "列式符合原题，先纠正求解。"
    else:
        # Different equations and a failed substitution cannot isolate one cause.
        return None
    why = (
        f"结果满足自列方程 {sum(written)}/2 条、原题条件 {sum(original)}/2 条。{failed}不符。"
        + first
    )
    return dict(
        status=status,
        conditions=original,
        reason=why + "未见可独立判定的末步核验，不追加错因。",
        action="给出正确的中间值，再按原题逐笔核对费用并写明票种和单位。"
        if tickets
        else "给出正确的中间值，再分别核对动物总数和脚数，说明每个系数对应的动物。",
        basis="B06 PDF42、54—57",
    )


def finding(route, key, rec, mat, proof):
    """Record what is established without regrading an unobserved terminal skill."""
    if route == "conflict" and "answer_review" in rec["flags"]:
        text = compact(mat["content"])
        model = re.fullmatch(
            r"(?:某|一个)数的(\d{1,7})倍(?:再)?加(\d{1,7})等于(\d{1,7})[，,](?:这个|该)数是多少[?？。]?",
            text,
        )
        value = compact(rec["answer_normalized"])
        if model and re.fullmatch(r"-?\d{1,7}", value) and value == compact(mat["answer"]):
            factor, offset, total = map(int, model.groups())
            if factor and factor * int(value) + offset == total:
                return dict(
                    status="score_conflict",
                    conditions=[True],
                    reason="提交值与参考答案一致，代回原数量关系成立，原评分却未满分。不计作知识错误。",
                    action="保留原分，核对最新版本及评分依据。核分前不安排针对性补测。",
                    basis="B06 PDF8、24—25",
                )
    if not proof:
        return None
    if key == "application_prior":
        return _context_check(rec, mat, proof)
    if key == "general_prior" and proof["basis"] == "simplification" and proof["passed"] == [False]:
        return dict(
            status="prior_dependency",
            conditions=[],
            reason="化简前后不恒等，一般性说明所需的中间式有误。不能另判不会说明。",
            action="先纠正合并，再给出正确简式，请独立说明整除依据，并说明为什么对任意整数成立。",
            basis="B05 PDF10、29—30、36",
        )
    if key == "system_prior" and proof["basis"] == "question" and not all(proof["passed"]):
        passed = proof["passed"]
        failed = "、".join(str(n) for n, v in enumerate(passed, 1) if not v)
        return dict(
            status="prior_dependency",
            conditions=passed,
            reason=f"代回原题满足 {sum(passed)}/2 条方程，第{failed}式不成立。前序已有错误，不能由此另判不会验解。",
            action="先纠正消元或回代。给出一组候选值，请逐式写出左右两边的值并判断是否同时成立。",
            basis="B06 PDF42、45、51",
        )
    return None
