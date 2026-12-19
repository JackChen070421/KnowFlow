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
