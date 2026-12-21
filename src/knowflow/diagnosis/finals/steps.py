"""Evidence on individual operations. A zero mark locates a review, never a cause."""

import re

from .algebra import (
    DIRECTION,
    compact,
    divisions,
    equal,
    expanded,
    first_relation,
    interval_result,
    line_text,
    movement,
    parse,
    positive_expansions,
    vector,
)
from .catalog import operations
from .skills import SKILLS


class Trace:
    def __init__(self, rec, mat):
        self.rec, self.mat = rec, mat
        self.key = mat["material_id"]
        self.main = mat["indicator_ids"][0]
        self.lines = [line_text(s) for s in rec["process_lines"]]
        self.text = "|".join(self.lines)
        self.points = [p["point_id"] for p in mat["rubric"]]
        scores = {v["point_id"]: v["score"] for v in rec["point_scores"]}
        # Practice exports provide only an overall mark, never point allocations.
        self.total_only = rec.get("total_only", False)
        self.lost = (
            set()
            if self.total_only
            else {p["point_id"] for p in mat["rubric"] if scores[p["point_id"]] < p["max_score"]}
        )
        self.evidence = []
        self.follows = set()

    def mark(self, skill, point, bad, line, reason="", *, indirect=False):
        if point > len(self.points) or (line is not None and line > len(self.lines)):
            return
        pos = self.points[point - 1]
        # A successful substep may coexist with a lost point; a contradictory
        # full score triggers review instead of manufacturing a new loss.
        if self.total_only:
            if line is None:
                return
            if bad and (
                self.rec["score"] == self.rec["max_score"]
                or skill in {"check", "check_model", "check_system", "explain", "meaning"}
            ):
                indirect = True
        elif bad and pos not in self.lost:
            indirect = True
        verdict = ("indirect" if indirect else "error") if bad else "correct"
        self.evidence.append(
            dict(
                skill=skill,
                root_indicator=SKILLS[skill].root,
                point_id=pos,
                line=line,
                verdict=verdict,
                basis="hypothesis"
                if verdict == "indirect"
                else "result"
                if line is None
                else "process",
                reason=reason or (SKILLS[skill].label if bad else "该操作符合当前式子"),
            )
        )

    def carry(self, *numbers):
        self.follows.update(self.points[n - 1] for n in numbers if n <= len(self.points))

    def result(self):
        direct = {v["point_id"] for v in self.evidence if v["verdict"] == "error"}
        # For total-only work an operation can be visible without knowing lost points.
        if self.total_only:
            direct = set()
        first = min((self.points.index(p) for p in direct), default=len(self.points))
        carried = {p for p in self.follows & self.lost - direct if self.points.index(p) > first}
        review = self.lost - direct - carried
        if not {"answer_review", "missing_answer"} & set(self.rec["flags"]):
            for i, p in enumerate(self.points, 1):
                if p in review and not direct:
                    if not any(
                        o["point_id"] == p and o["verdict"] == "indirect" for o in self.evidence
                    ):
                        self.evidence.append(
                            dict(
                                skill=f"review.{self.key}.{i}",
                                root_indicator=self.main,
                                point_id=p,
                                verdict="unresolved",
                                basis="unknown",
                                line=None,
                                reason="证据不足，需核验该评分点，不能视为独立错误",
                            )
                        )
                    break
        return dict(
            record_id=self.rec["record_id"],
            student_id=self.rec["student_id"],
            material_id=self.key,
            node_id=self.rec["node_id"],
            loss_indicator=self.main,
            score=self.rec["score"],
            possible=self.rec["max_score"],
            flags=list(self.rec["flags"]),
            repeat_of=None,
            operations=operations(self.key, self.evidence),
            observations=self.evidence,
            direct=sorted(direct),
            carried=sorted(carried),
            review=sorted(review),
        )


def objective(t):
    """Only score an operation if it is the output being asked for."""
    k = t.key
    a = compact(t.rec["answer_normalized"])
    expected = compact(t.mat.get("answer", ""))
    bad = bool(t.lost)
    if not a or not expected or bad == (a == expected):
        return
    single = {
        "Q001": "model",
        "Q003": "like",
        "Q008": "like",
        "Q033": "system",
        "Q042": "negate",
        "Q050": "constraint",
        "Q051": "constraint",
        "Q069": "addition",
        "Q070": "addition",
        "Q072": "product",
        "Q073": "quotient",
        "Q074": "quotient",
        "Q075": "power",
    }
    if k in single:
        if k in {"Q069", "Q070", "Q072", "Q073", "Q074", "Q075"} and not re.fullmatch(
            r"-?\d{1,8}", a
        ):
            return
        if (
            bad
            and k in {"Q072", "Q073", "Q074"}
            and not (re.fullmatch(r"-?\d{1,8}", expected) and int(a) == -int(expected))
        ):
            return
        if bad and k == "Q003" and a not in set("ABCD"):
            return
        if bad and k in {"Q001", "Q033", "Q050", "Q051"} and not re.search(r"[xy]", a):
            return
        t.mark(single[k], 1, bad, None, "按单项任务直接核对所填结果，不推断中间步骤")
    elif k in {"Q004", "Q012", "Q017"}:
        # Same literal basis with an inconsistent coefficient is observable.
        if (
            not bad
            or (k == "Q017" and re.fullmatch(r"[+-]?\d*x²y", a))
            or (
                k != "Q017"
                and re.fullmatch(r"[+-]?\d*x[+-]\d+", a)
                and vector(a) != vector(expected)
                and vector(a)
                and vector(expected)
            )
        ):
            t.mark("combine", 1, bad, None, "核对化简结果的系数和常数")
    elif k in {"Q005", "Q010", "Q067", "Q068"}:
        skill = {"Q005": "distribute", "Q010": "bracket"}.get(k, "minus")
        if not bad:
            t.mark(skill, 1, False, None, "单项计算结果正确")
            return
        source = compact(t.mat.get("content", ""))
        pattern = False
        if k == "Q005":
            pattern = any(error for _, error in positive_expansions(source, [a]))
        elif k == "Q010":
            pattern = bool(
                re.fullmatch(r"-\d+a\+\d+", expected) and a == expected.replace("+", "-")
            )
        elif m := re.search(r"\(?(-?\d{1,6})\)?-\(-(\d{1,6})\)", source):
            pattern = a == str(int(m[1]) - int(m[2]))
        if pattern:
            t.mark(
                skill,
                1,
                True,
                None,
                "答案符合一种常见错误模式，缺少过程，需另题验证",
                indirect=True,
            )
    elif k in {"Q041", "Q038"} and bad and re.fullmatch(r"x[<>≤≥]-?\d+", a) and len(expected) > 2:
        if a[1] == DIRECTION.get(expected[1]):
            t.mark(
                "flip" if k == "Q041" else "positive",
                1,
                True,
                None,
                "仅见最终方向异常",
                indirect=True,
            )
        if k == "Q041" and a[2:] == expected[2:].lstrip("-") and a[2:] != expected[2:]:
            t.mark("quotient", 1, True, None, "仅见边界值符号异常", indirect=True)
    elif k in {"Q045", "Q047", "Q048"}:
        if not bad or "或" in a:
            t.mark("join", 1, bad, None, "直接考查已有解集的交集")
        if k != "Q048" and (
            not bad
            or (
                re.fullmatch(r"-?\d+[<≤]x[<≤]-?\d+", a)
                and re.sub("[<≤]", "", a) == re.sub("[<≤]", "", expected)
            )
        ):
            if bad:
                t.mark("join", 1, False, None, "已取交集，仅端点取舍不同")
            t.mark("endpoint", 1, bad, None)


def distribute(t, source, point):
    results = list(positive_expansions(source, t.lines))
    if results:
        pos, bad = max(results, key=lambda entry: entry[1])
        t.mark("distribute", point, bad, pos, "核对正系数乘入括号内各项的结果")


def check_work(t, skill, point, ready):
    if not ready:
        return
    pos = next(
        (i for i, s in enumerate(t.lines, 1) if re.search("检验|验算|代回|成立|验证|符合|满足", s)),
        None,
    )
    if pos or point in lost_numbers(t):
        t.mark(skill, point, not pos, pos or len(t.lines), "检查是否给出题目要求的核验")


def linear(t):
    k = t.key
    lines = t.lines
    text = t.text
    expansions = {"Q055", "Q056", "Q057", "Q058", "Q059", "Q061", "Q009", "Q015", "Q018"}
    if k in {"Q009", "Q015", "Q018", "Q022", "Q055", "Q057", "Q062"}:
        distribute(t, t.mat.get("content", ""), 1)
    elif k in {"Q025", "Q058"}:
        distribute(t, lines[0], 2 if k == "Q025" else 1)
    changed = None
    if k in expansions:
        changed = expanded([compact(t.mat.get("content", "")), *lines], lines)
        if changed:
            line, bad = changed
            t.mark("bracket", 2 if k == "Q059" else 1, bad, line)
    if k in {"Q009", "Q015", "Q018"}:
        if k in {"Q009", "Q015"}:
            end = lines[-1].rstrip("。").lstrip("=")
            reference = compact(t.mat.get("answer", ""))
            final = compact(t.rec["answer_normalized"])
            if (
                end == reference
                and reference
                and final
                and (final == reference or final.replace("+", "-") == reference.replace("+", "-"))
            ):
                t.mark(
                    "copy",
                    3,
                    final != reference and final.replace("+", "-") == reference.replace("+", "-"),
                    len(lines),
                )
        if changed:
            idx, bad = changed
            a = vector(lines[idx - 1].replace("原式", "").strip("。"))
            pos, b = next(
                (
                    (i, v)
                    for i, s in enumerate(lines[idx:], idx + 1)
                    if (v := vector(s.strip("。")))
                ),
                (None, None),
            )
            if a and b:
                t.mark("combine", 2, a != b, pos)
                if a == b and bad:
                    t.carry(2, 3)
                if (
                    a != b
                    and k != "Q018"
                    and t.rec["answer_normalized"]
                    and lines[-1].rstrip("。").endswith(t.rec["answer_normalized"])
                ):
                    t.carry(3)
            if k == "Q018" and not bad and a and a == b:
                t.mark(
                    "explain",
                    3,
                    not any(w in text for w in ("与x无关", "没有x", "不含x")),
                    len(lines),
                    "检查是否给出与变量取值无关的理由",
                )
        return
    if k in {"Q058", "Q025", "Q063"}:
        first = lines[0].rstrip("。")
        target = {"Q058": "=6", "Q025": "=24", "Q063": "≤3"}[k]
        # Do not award the step from the right side alone. The left
        # multipliers must be visible too (an alternative multiple is legal).
        pattern = {
            "Q058": r"3\(x\+1\)-2\(2x-1\)=",
            "Q025": r"3\(x-1\)\+2\(x\+1\)=",
            "Q063": r"2x-1-3x≤",
        }[k]
        if re.search(pattern + r"-?\d+$", first):
            t.mark("denominator", 1, not first.endswith(target), 1)
    if k == "Q025":
        if "3x-1+2x+1" in text:
            if "5x=24" in text and "x=24/5" in text:
                t.carry(3)
        elif "5x-1=4" in text and "x=1" in text:
            t.carry(2, 3)
        check_work(t, "check", 3, "x=5" in text and not lost_numbers(t) - {3})
        steps = [
            (i, expr)
            for i, line in enumerate(lines, 1)
            for expr in re.split("[,，;]", line.rstrip("。"))
            if parse(expr)
        ]
        for (_, a), (p, b) in zip(steps, steps[1:], strict=False):
            if a.count("x") > 1 and b.count("x") == 1 and equal(parse(a), parse(b)):
                t.mark("combine", 2, False, p)
            if (bad := movement(a, b)) is not None:
                t.mark("transfer", 3, bad, p)
        return
    # Find intermediate equations and compare their solution sets over Q.
    seq = []
    exprs = {}
    for index, s in enumerate(lines, 1):
        expr = re.sub(
            r"^(去分母得|两边同乘\d+[：:]|去括号得|解得|移项得|合并得|所以|∴|解|得|[:：])+", "", s
        ).rstrip("。")
        if parsed := parse(expr):
            seq.append((index, parsed))
            exprs[index] = expr
    if k in {"Q040", "Q043"} and seq:
        pos = seq[0][0]
        if (bad := movement(first_relation(t.mat.get("content", "")), exprs[pos])) is not None:
            t.mark("transfer", 1, bad, pos)
    if k == "Q059" and "代入" in lines[0] and re.search(r"x-\d*\(\d*x[+-]\d+\)=", lines[0]):
        if "3x-2(2x-1)=5" in lines[0]:
            t.mark("substitute", 1, False, 1)
    if k in {
        "Q055",
        "Q056",
        "Q057",
        "Q058",
        "Q061",
        "Q062",
        "Q063",
        "Q022",
        "Q040",
        "Q043",
        "Q059",
    }:
        for pos, coef, op, end, expected, actual in divisions(text.replace("。", "")):
            if coef < 0:
                point = 2 if k in {"Q059", "Q043"} else 3
                if abs(actual) == abs(expected) and expected:
                    t.mark(
                        "quotient", point, actual != expected, pos, "按所写上一步复算负系数除法的商"
                    )
                if op != "=":
                    t.mark(
                        "flip",
                        2 if k == "Q043" else point,
                        end != DIRECTION[op],
                        pos,
                        "由实际负系数单独核对方向，不使用商的符号代替方向判断",
                    )
            elif op != "=":
                t.mark("positive", 2 if k == "Q040" else 3, end != op, pos)
            if expected == actual and DIRECTION[op] == end and coef < 0 and k != "Q059":
                t.carry(3)
    if k in {"Q055", "Q056", "Q057", "Q058", "Q059", "Q061", "Q062", "Q063", "Q022"}:
        for j, ((prev, a), (pos, b)) in enumerate(zip(seq, seq[1:], strict=False)):
            before, after = exprs[prev], exprs[pos]
            same = equal(a, b)
            if before == after:
                continue
            point = 3 if k == "Q057" and j > 0 else 2
            move = movement(before, after)
            if move is not None:
                t.mark("transfer", point, move, pos, "按移项前的式子核对跨边项的符号")
            # Combining coefficients is a separate check, even on a line
            # which also moves a constant to the other side.
            if (
                before.count("x") > after.count("x")
                and after.count("x") >= 1
                and (k == "Q022" or not re.match(r"x[=<>≤≥]", after))
                and a.op == b.op
                and (a.coefficient == b.coefficient or not move and k in {"Q057", "Q062", "Q063"})
            ):
                t.mark("combine", point, a.coefficient != b.coefficient, pos)
            if (
                k in {"Q022", "Q061", "Q062", "Q063"}
                and a.coefficient == b.coefficient
                and a.op == b.op
            ):
                rhs = before.split(a.op)[1]
                if re.fullmatch(r"-?\d+([+-]\d+)+", rhs) and re.fullmatch(
                    r"-?\d+", after.split(b.op)[1]
                ):
                    t.mark(
                        "addition",
                        3 if k == "Q022" else 2,
                        a.rhs != b.rhs,
                        pos,
                        "复算已写出的有理数加减",
                    )
            if same:
                final = bool(re.fullmatch(r"x[=<>≤≥]-?\d+(/\d+)?", after))
                t.carry(3 if final and k != "Q059" else point)
        if k == "Q022":
            check_work(
                t,
                "check",
                3,
                len(seq) >= 3 and not lost_numbers(t) - {3} and equal(seq[-2][1], seq[-1][1]),
            )
    if k == "Q043":
        check_work(t, "check", 3, len(seq) >= 2 and not lost_numbers(t) - {3})
        if any(e["skill"] == "flip" and e["verdict"] == "error" for e in t.evidence):
            t.carry(3)
    if k == "Q040":
        if "x≤8/3" in text and "10-2" in text:
            t.carry(2, 3)
        if ("空心" in text or "实心" in text) and seq:
            op = seq[-1][1].op
            bad = (
                ("空心" in text) != (op in "<>")
                or ("右" in text and op in "<≤")
                or ("左" in text and op in ">≥")
            )
            t.mark("numberline", 3, bad, len(lines))
            if not bad:
                t.carry(3)
    if k == "Q059":
        # Check substitution against the *student's* x, even after a lost point.
        xs = re.search(r"(?:^|\|)x=(-?\d{1,6})(?:[。|]|$)", text)
        ys = re.search(r"=(-?\d{1,6})。?$", lines[-1])
        if xs and ys and "y=" in lines[-1]:
            bad = 2 * int(xs[1]) - 1 != int(ys[1])
            t.mark("back", 3, bad, len(lines), "复核回代后求另一个未知数的运算")
            if not bad:
                t.carry(3)


def lost_numbers(t):
    return {i for i, p in enumerate(t.points, 1) if p in t.lost}


def intervals(t):
    if len(t.lines) < 3:
        return
    k = t.key
    parts = []
    given = re.findall(
        r"-?\d*x[+-]\d+[<>≤≥]-?\d+|-?\d+[+-]\d*x[<>≤≥]-?\d+|\d+x[<>≤≥]-?\d+",
        compact(t.mat.get("content", "")),
    )
    for pos, s in enumerate(t.lines[:2], 1):
        found = re.findall(r"(?<![\dx-])x([<>≤≥])(-?\d{1,8})(?![/\d])", s)
        if not found:
            return
        op, value = found[-1]
        parts.append((op, int(value)))
        point = 1 if k == "Q046" else pos
        expressions = [first_relation(part) for part in re.split(r"[,，;]", s)]
        if len(given) == 2 and k in {"Q046", "Q049"}:
            expressions.insert(0, given[pos - 1])
        elif len(given) == 1 and (k, pos) in {("Q064", 2), ("Q065", 1)}:
            expressions.insert(0, given[0])
        for left, right in zip(expressions, expressions[1:], strict=False):
            if (bad := movement(left, right)) is not None:
                t.mark("transfer", point, bad, pos)
        for _, coef, before, end, expected, actual in divisions(
            re.sub(r"^.*(?:得|:)", "", s.replace("。", ""))
        ):
            if coef >= 0:
                if coef > 1:
                    t.mark("positive", point, before != end, pos)
                continue
            t.mark("flip", point, end != DIRECTION[before], pos)
            if expected and abs(actual) == abs(expected):
                t.mark("quotient", point, actual != expected, pos)
        if k == "Q064" and pos == 1 and re.search(r"2x-[12]<", s):
            t.mark("distribute", 1, "2x-1<" in s, 1)
        if k == "Q065" and pos == 2:
            if "3x+1≥" in s:
                t.mark("distribute", 2, True, 2)
            elif "3x+3≥" in s:
                t.mark("distribute", 2, False, 2)
        if (
            k == "Q046"
            and pos == 2
            and len(given) == 2
            and (start := parse(given[1]))
            and start.coefficient > 1
            and equal(start, parse(expressions[-1]))
            and not any(o["skill"] == "positive" for o in t.evidence)
        ):
            t.mark("positive", 1, False, pos, "直接对照第二个不等式的正系数化简结果")
    expected = interval_result(*parts)
    last = t.lines[-1].rstrip("。")
    point = 2 if k == "Q046" else 3
    if "或" in last:
        t.mark("join", point, True, len(t.lines))
        if k == "Q046":
            t.carry(3)
    elif last.endswith(expected):
        t.mark("join", point, False, len(t.lines), "交集符合学生前两步所得区间")
        t.carry(point, 3)
        if expected.count("<") + expected.count("≤") == 2:
            t.mark("endpoint", 3, False, len(t.lines))
    elif re.sub("[<>≤≥]", "", last).endswith(re.sub("[<>≤≥]", "", expected)):
        t.mark("join", point, False, len(t.lines))
        t.mark("endpoint", 3, True, len(t.lines))
    elif t.points[point - 1] in t.lost:
        t.mark(
            "join", point, True, len(t.lines), "交集与前两步不一致，需核对具体区间", indirect=True
        )


def positive_division(t):
    for pos, coef, op, end, _, _ in divisions(t.text.replace("。", "")):
        if coef > 1 and op != "=":
            t.mark("positive", 2, op != end, pos)


def other(t):
    k = t.key
    text = t.text
    lost = lost_numbers(t)
    n = len(t.lines)
    if k in {"Q071", "Q076"}:
        if n >= 2 and re.fullmatch(r"=-?\d+", t.lines[-1].rstrip("。")):
            prior = t.lines[-2].strip("=。")
            if re.fullmatch(r"-?\d+([+-]\d+)+", prior) and (v := vector(prior)):
                t.mark(
                    "addition",
                    3,
                    v != vector(t.lines[-1].strip("=。")),
                    n,
                    "从已写出的上一步复算加减结果",
                )
        if k == "Q076" and re.search(r"3-(?:\(-10\)|10)\+\(-3\)", t.lines[0]):
            t.mark("precedence", 1, False, 1, "先算乘除，再算加减")
        if k == "Q071":
            if "5-2-4" in t.lines[0] or "5+2-4" in t.lines[0]:
                t.mark("minus", 1, "5-2-4" in t.lines[0], 1)
                if "2-2-4" in text and text.endswith(("-4", "-4。")):
                    t.carry(2, 3)
        elif "(-2)×(-2)" in text:
            t.mark("precedence", 1, True, 1)
            if "4-3" in text:
                t.carry(2, 3)
        elif "3-10" in t.lines[0] or "3-(-10)" in t.lines[0]:
            if "3-10" in t.lines[0]:
                t.mark("product", 1, True, 1, "负数乘积未保留负号，另核查外层减号")
                if "3-10-3" in text and text.endswith(("-10", "-10。")):
                    t.carry(2, 3)
            else:
                t.mark("product", 1, False, 1)
                if n >= 2:
                    t.mark("minus", 2, "3-10" in t.lines[1], 2)
                    if "3-10-3" in t.lines[1] and "-10" in t.lines[-1]:
                        t.carry(3)
    elif k == "Q060":
        if "代入" in text and re.search(r"\d+-y=7", text):
            p = next(i for i, s in enumerate(t.lines, 1) if "-y=7" in s)
            if (known := re.search(r"(?:^|\|)x=(\d{1,6})(?!\d)", text)) and "y=7-2" not in text:
                x = int(known[1])
                if f"{2 * x}-y=7" in t.lines[p - 1]:
                    t.mark("back", 3, False, p, "按学生求出的未知数核对代入")
        if "相减" in text and "x=21" in text:
            t.mark("eliminate", 1, True, 2)
            if "42-y=7" in text and "y=35" in text:
                t.mark("back", 3, False, n)
                t.carry(2, 3)
        elif "相加" in text and re.search(r"7x=(?:7|21)(?!\d)", text):
            t.mark("eliminate", 1, False, 2)
            t.mark("addition", 2, "7x=21" in text, 2, "检查消元后右侧的有理数加法")
            if "6-y=7" in text and "y=-1" in text:
                t.carry(3)
            if "-y=5" in text:
                t.mark("quotient", 3, "|y=5" in text, n)
            elif "y=7-2" in text:
                t.mark("back", 3, True, n, "回代变形中丢失未知数前的负号")

    elif k == "Q066":
        if any(term in text for term in ("12x+5(20-x)≤156", "12x+5(20-x)≥156", "12x+5×20≤156")):
            t.mark("constraint", 1, "≥156" in text or "5×20" in text, 2)
            if ("7x≥56" in text and "至少8" in text) or ("12x≤56" in text and "最多4" in text):
                t.carry(2, 3)
            for i, s in enumerate(t.lines, 1):
                if re.search(r"(?:7|11|12)x[≤≥]56", s):
                    if i > 1 and "100-" in t.lines[i - 2]:
                        t.mark("combine", 2, ("100-x" in t.lines[i - 2]) != ("11x" in s), i)
                    if i > 1 and "100" in t.lines[i - 2]:
                        t.mark("transfer", 2, False, i, "核对常数移项")
            positive_division(t)
            if "100-5x" in text or "100-x" in text:
                t.mark(
                    "distribute",
                    2,
                    "100-x" in text,
                    next(i for i, s in enumerate(t.lines, 1) if "100-" in s),
                )
                if "11x≤56" in text and "最多5" in text:
                    t.carry(3)
            if 1 not in lost and 2 not in lost:
                t.mark(
                    "meaning",
                    3,
                    "最多" not in text and "整数" not in text,
                    n,
                    "核查是否解释整数上限",
                )
    elif k in {"Q006", "Q014"}:
        reference = compact(t.mat.get("answer", ""))
        answer = compact(t.rec["answer_normalized"])
        if reference and answer:
            if reference.endswith(("人", "厘米")) and answer.endswith(
                "人" if reference.endswith("人") else "厘米"
            ):
                t.mark("unit", 3, False, None)
            elif 3 in lost and reference in {answer + "人", answer + "厘米"}:
                t.mark("unit", 3, True, None)
        if k == "Q006" and ("长" in text or "C=" in text):
            if any(expr in text for expr in ("2×(长+宽)", "(长+宽)×2", "2×长+宽", "周长=长+宽")):
                t.mark("model", 1, "2×长+宽" in text or "周长=长+宽" in text, 1)
            elif "C=2[" in text:
                t.mark("model", 2, False, 1)
            if "2(2x+3)" in text:
                t.mark(
                    "combine", 3, False, next(i for i, s in enumerate(t.lines, 1) if "2(2x+3)" in s)
                )
            elif "C=2[" in text and "4x+6" in text:
                t.mark("distribute", 3, False, n)
                t.mark("combine", 3, False, n)
            if "3x+6" in text or (n == 3 and text.endswith(("2x+3", "2x+3。"))):
                t.carry(2, 3)
            if "2(2x+3)" in text and re.search(r"4x\+[36](?!\d)", text):
                t.mark("distribute", 3, "4x+3" in text, n)
        elif (
            k == "Q014"
            and "女生" in text
            and any(expr in text for expr in ("2x-3", "2x+3", "2(x-3)"))
        ):
            t.mark(
                "model",
                2 if lost == {2, 3} else 1,
                "2x+3" in text or "2(x-3)" in text or "全班(2x-3)" in text,
                1 if 1 in lost else 2,
            )
            if any(
                a in text and b in text
                for a, b in (("2x-3", "3x-3"), ("2x+3", "3x+3"), ("2(x-3)", "3x-6"))
            ):
                t.mark("combine", 3, False, n, "按所列人数关系检查合并结果")
            if "全班(2x-3)" in text and compact(t.rec["answer_normalized"]).startswith("2x-3"):
                t.carry(3)
            if "3x-6" in text or "3x+3" in text:
                t.carry(2, 3)
    elif k == "Q011":
        if n >= 2 and "3n" in text:
            t.mark("combine", 2, "3n+2" in text, 2)
            if 2 not in lost:
                t.mark("explain", 3, "倍数" not in text, n)
    elif k == "Q028":
        if "2y=12" in text:
            t.mark("eliminate", 1, True, 1)
            if "y=6" in text and "9-6=3" in text:
                t.mark("back", 2, False, n)
                t.carry(2)
        elif "2x=12" in text:
            t.mark("eliminate", 1, False, 1)
            if match := next(
                (
                    (i, s)
                    for i, s in enumerate(t.lines, 1)
                    if re.search(r"(?<![\d-])y=-?3(?!\d)", s)
                ),
                None,
            ):
                t.mark("back", 2, "y=-3" in match[1], match[0])
            check_work(t, "check_system", 3, not lost - {3})
    elif k == "Q031" and "y=" in text:
        if "y=1-x" in text or "y=x-1" in text:
            t.mark("substitute", 1, "y=1-x" in text, 1)
        if m := re.search(r"y=(-?\d{1,6})-(-?\d{1,6})=(-?\d{1,6})", text):
            t.mark("back", 3, int(m[1]) - int(m[2]) != int(m[3]), text[: m.start()].count("|") + 1)
        if "x=10" in text and "1-10=-9" in text:
            t.carry(2, 3)
        if not lost or lost == {3}:
            t.mark(
                "check_system", 3, not any(w in text for w in ("检验", "验算", "代回", "成立")), n
            )
    elif k in {"Q034", "Q036"}:
        known = ("2x+y=80", "2x+y=70") if k == "Q034" else ("2x+4y=26", "4x+2y=26")
        if n >= 2 and any(expr in t.lines[1] for expr in known):
            if (
                "代入" in text
                and "x+80-2x" not in text
                and re.search(r"(?:3x=90|20-2y\+4y=26)", text)
            ):
                t.mark(
                    "substitute", 2, False, next(i for i, s in enumerate(t.lines, 1) if "代入" in s)
                )
            if "①×" in text and ("3x=90" in text or "2y=6" in text):
                t.mark(
                    "eliminate",
                    2,
                    False,
                    next(i for i, s in enumerate(t.lines, 1) if "3x=90" in s or "2y=6" in s),
                )
            t.mark("system", 1, "2x+y=70" in text or "4x+2y=26" in text, 2)
            if ("x=20" in text and "y=30" in text) or ("x=3" in text and "y=7" in text):
                t.carry(2)
            elif "x+80-2x" in text:
                t.mark("substitute", 2, True, 3)
            if not lost or lost == {3}:
                t.mark(
                    "check_model",
                    3,
                    not any(w in text for w in ("检验", "验算", "满足", "符合")),
                    n,
                )
    elif k == "Q052":
        if "3x≥60" in text or "3x≥60+18" in text:
            p = next(i for i, s in enumerate(t.lines, 1) if "3x≥" in s)
            if "18+3x≥60" in text and "3x≥42" in text:
                t.mark(
                    "transfer", 2, False, next(i for i, s in enumerate(t.lines, 1) if "3x≥42" in s)
                )
            positive_division(t)
            t.mark("constraint", 1, "60+18" in text or "3x≥60" in text and "18+" not in text, p)
            if ("x≥26" in text and "至少26" in text) or ("x≥20" in text and "至少20" in text):
                t.carry(2, 3)
            if not lost or lost == {3}:
                t.mark("meaning", 3, not re.search(r"14(人|名)|整数", text), n)
    elif k == "Q054" and ("x-20≥5" in text or "x-20>5" in text):
        t.mark("constraint", 1, "x-20>5" in text, 1)
        if "x≥25" in text or "x>25" in text:
            t.mark("transfer", 1, False, 1)
            if "25<x≤30" in text or "25≤x≤30" in text:
                t.mark("join", 3, False, 3)
                t.mark("endpoint", 3, ("x>25" in text) != ("25<x" in text), 3)
        if "25<x≤30" in text:
            t.carry(3)


def assess(rec, mat, *, crosscheck=None):
    t = Trace(rec, mat)
    if "answer_review" in rec["flags"] or "missing_answer" in rec["flags"]:
        return t.result()
    if len(t.points) == 1:
        objective(t)
    elif t.lines:
        if t.key in {"Q046", "Q049", "Q064", "Q065"}:
            intervals(t)
        elif t.key in {
            "Q009",
            "Q015",
            "Q018",
            "Q022",
            "Q025",
            "Q040",
            "Q043",
            "Q055",
            "Q056",
            "Q057",
            "Q058",
            "Q059",
            "Q061",
            "Q062",
            "Q063",
        }:
            linear(t)
        else:
            other(t)
        if crosscheck:
            crosscheck(t)
    return t.result()
