"""Small, non-executing reader for linear intermediate expressions in the finals corpus."""

import re
from fractions import Fraction
from typing import NamedTuple

DIRECTION = {"<": ">", ">": "<", "≤": "≥", "≥": "≤", "=": "="}
TERM = r"(?:\d*[xaybn]|\d+(?:/\d+)?)"
SIDE = rf"[+-]?{TERM}(?:[+-]{TERM})*"
REL = r"[=<>≤≥]"


def compact(s):
    return re.sub(r"\s+", "", s).replace("−", "-").replace(">=", "≥").replace("<=", "≤")


def vector(expr):
    """Coefficients of a linear expression with no remaining brackets."""
    expr = expr.strip("=")
    if len(expr) > 150 or not re.fullmatch(SIDE, expr):
        return None
    terms = [Fraction(0) for _ in range(6)]
    for token in re.findall(rf"[+-]?{TERM}", expr):
        unit = token[-1]
        try:
            if unit in "xaybn":
                c = token[:-1]
                terms["xaybn".index(unit)] += Fraction(c + "1" if c in ("", "+", "-") else c)
            else:
                terms[-1] += Fraction(token)
        except (ValueError, ZeroDivisionError):
            return None
    return tuple(terms)


class Linear(NamedTuple):
    coefficient: Fraction
    op: str
    rhs: Fraction

    def solution(self):
        if not self.coefficient:
            return None
        return (
            DIRECTION[self.op] if self.coefficient < 0 else self.op,
            self.rhs / self.coefficient,
        )


def parse(expr):
    match = re.fullmatch(rf"({SIDE})({REL})({SIDE})", expr)
    if not match:
        return None
    a, op, b = match.groups()
    u, v = vector(a), vector(b)
    if not u or not v or any(u[1:5] + v[1:5]):
        return None
    return Linear(u[0] - v[0], op, v[-1] - u[-1])


def equal(a, b):
    return bool(a and b and a.solution() and a.solution() == b.solution())


def expanded(sources, lines):
    """Find the distributed second term of -k(ax ± b), including a coefficient of one."""
    for text in sources:
        match = re.search(r"-(\d{0,6})\((\d{0,6})([xa])([+-])(\d{0,6})(b?)\)", text)
        if not match:
            continue
        k, a, x, sign, b, y = match.groups()
        factor = int(k or 1)
        head = str(factor * int(a or 1))
        tail = str(factor * int(b or 1))
        left = "-" + ("" if head == "1" else head) + x
        right = ("" if y and tail == "1" else tail) + y
        for pos, line in enumerate(lines, 1):
            result = re.search(
                re.escape(left) + r"([+-])" + re.escape(right) + r"(?!\d|[xab])", line
            )
            if result:
                return pos, result[1] == sign
    return None


def divisions(text):
    """Recover the actual divisor from the preceding line, including an earlier slip."""
    pattern = (
        rf"(?<![\dx])(-?\d*)x({REL})([+-]?\d+(?:/\d+)?)[,，;；。|]*x({REL})([+-]?\d+(?:/\d+)?)"
    )
    for match in re.finditer(pattern, text):
        a, op, b, last, result = match.groups()
        if not a or max(map(len, (a, b, result))) > 30 or (op == "=") != (last == "="):
            continue
        try:
            divisor = int("-1" if a == "-" else a)
            correct = Fraction(b) / divisor
            actual = Fraction(result)
        except (ValueError, ZeroDivisionError):
            continue
        yield (text.count("|", 0, match.end()) + 1, divisor, op, last, correct, actual)


def interval_result(a, b):
    """Compute the intersection using the student's endpoints, not the reference endpoints."""
    if a[0] in "<≤":
        a, b = b, a
    if a[0] in "<≤":
        return "x" + min((a, b), key=lambda z: (z[1], z[0] == "≤"))[0] + str(min(a[1], b[1]))
    if b[0] in ">≥":
        return "x" + max((a, b), key=lambda z: (z[1], z[0] == ">"))[0] + str(max(a[1], b[1]))
    if a[1] > b[1] or (a[1] == b[1] and (a[0] == ">" or b[0] == "<")):
        return "无解"
    if a[1] == b[1]:
        return "x=" + str(a[1])
    return f"{a[1]}{DIRECTION[a[0]]}x{b[0]}{b[1]}"
