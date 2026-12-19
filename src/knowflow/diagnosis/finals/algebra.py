"""Small, non-executing reader for linear intermediate expressions in the finals corpus."""

import re
from fractions import Fraction
from typing import NamedTuple

DIRECTION = {"<": ">", ">": "<", "≤": "≥", "≥": "≤", "=": "="}
TERM = r"(?:\d*[xaybn]|\d+(?:/\d+)?)"
SIDE = rf"[+-]?{TERM}(?:[+-]{TERM})*"
REL = r"[=<>≤≥]"


def compact(s):
    table = str.maketrans("−－＋＝（）＜＞·⋅＊*：；", "--+=()<>××××:;")
    return re.sub(r"\s+", "", s.translate(table)).replace(">=", "≥").replace("<=", "≤")


def line_text(raw):
    """Strip layout, not algebra. Preserve one output per original process line."""
    s = raw.strip()
    s = re.sub(
        r"^(?:\d{1,2}[.．](?!\d)|\d{1,2}、|第[一二三四五六七八九十\d]+步[：:、，,]?|(?:[（(]\d{1,2}[)）]|[①-⑩])(?![×÷*/]))\s*",
        "",
        s,
    )
    s = compact(s).replace("求和", "相加").replace("作差", "相减")
    s = re.sub(
        r"^(?:(?:所以|因此|故|∴|于是|解答?|得|整理得|化简可得|去括号得|移项得|合并得)[,:，]*)+",
        "",
        s,
    )
    return re.sub(r"([,，;:])(?:所以|因此|∴|故)(?=[-0-9xy])", r"\1", s)


def first_relation(text):
    m = re.search(rf"({SIDE})({REL})({SIDE})", compact(text))
    return m[0] if m else ""


def movement(before, after):
    """Check a change of sides separately from collecting terms.

    Return None for scaling, an unsupported form, or a numerical slip
    not explained by a sign change. A matching solution alone isn't proof.
    """
    a, b = parse(before), parse(after)
    if not a or not b or a.op != b.op:
        return None
    left, right = before.split(a.op)
    x, y = after.split(b.op)
    if not a.coefficient or vector(x)[-1] or vector(y)[0]:
        return None
    constant = vector(left)[-1]
    coeff = vector(right)[0]
    if not (constant or coeff):
        return None
    if a.coefficient == b.coefficient and a.rhs == b.rhs:
        return False
    # A coefficient error in an independent combination can coexist with
    # a correct, explicitly written transfer of constants.
    if constant and not coeff and a.rhs == b.rhs and re.search(r"\d[+-]", y):
        return False
    if a.coefficient == b.coefficient and constant and b.rhs == a.rhs + 2 * constant:
        return True
    if a.rhs == b.rhs and coeff and b.coefficient == a.coefficient + 2 * coeff:
        return True
    return None


def positive_expansions(source, lines):
    """Verify both products of each positive k(ax+b), including an omitted factor."""
    for m in re.finditer(
        r"(?<![\dxab-])(\d{1,5})\((\d{0,5})([ax])([+-])(\d{0,5})(b?)\)", compact(source)
    ):
        k, a, x, sign, b, y = m.groups()
        if not b and not y:
            continue
        k = int(k)
        if k < 2:
            continue
        head = str(k * int(a or 1)) + x
        tail = str(k * int(b or 1)) + y
        original = (a + x, (b or "") + y)
        for pos, line in enumerate(lines, 1):
            for left, right, bad in [
                (head, tail, False),
                (head, original[1], True),
                (original[0], tail, True),
            ]:
                if re.search(r"(?<![\d-])" + re.escape(left + sign + right) + r"(?![\dxab])", line):
                    yield pos, bad
                    break
            else:
                continue
            break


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
    pattern = rf"(?:^|[|,:，;。得])(-?\d*)x({REL})([+-]?\d+(?:/\d+)?(?:[+-]\d+){{0,8}})[,，;；。|]+x({REL})([+-]?\d+(?:/\d+)?)(?![\d/+.\-])"
    for match in re.finditer(pattern, text):
        a, op, b, last, result = match.groups()
        if not a or max(map(len, (a, b, result))) > 30 or (op == "=") != (last == "="):
            continue
        try:
            divisor = int("-1" if a == "-" else a)
            amounts = vector(b)
            if not amounts:
                continue
            correct = amounts[-1] / divisor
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
