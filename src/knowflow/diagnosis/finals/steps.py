"""Evidence on individual operations. A zero mark locates a review, never a cause."""

import re

from .algebra import DIRECTION, compact, divisions, equal, expanded, interval_result, parse, vector
from .skills import SKILLS


class Trace:
    def __init__(self, rec, mat):
        self.rec, self.mat = rec, mat
        self.key = mat["material_id"]
        self.main = mat["indicator_ids"][0]
        self.lines = [
            compact(re.sub(r"^\s*\d+[.．、]\s*", "", s)).replace("解:", "").replace("解：", "")
            for s in rec["process_lines"]
        ]
        self.text = "|".join(self.lines)
        self.points = [p["point_id"] for p in mat["rubric"]]
        scores = {v["point_id"]: v["score"] for v in rec["point_scores"]}
        self.lost = {p["point_id"] for p in mat["rubric"] if scores[p["point_id"]] < p["max_score"]}
        self.evidence = []
        self.follows = set()

    def mark(self, skill, point, bad, line, reason="", *, indirect=False):
        if point > len(self.points) or (line is not None and line > len(self.lines)):
            return
        pos = self.points[point - 1]
        # A successful substep may coexist with a lost point; a contradictory
        # full score triggers review instead of manufacturing a new loss.
        if bad and pos not in self.lost:
            indirect = True
        verdict = ("indirect" if indirect else "error") if bad else "correct"
        self.evidence.append(
            dict(
                skill=skill,
                root_indicator=SKILLS[skill].root,
                point_id=pos,
                line=line,
                verdict=verdict,
                reason=reason or (SKILLS[skill].label if bad else "该操作符合当前式子"),
            )
        )

    def carry(self, *numbers):
        self.follows.update(self.points[n - 1] for n in numbers if n <= len(self.points))

    def result(self):
        direct = {v["point_id"] for v in self.evidence if v["verdict"] == "error"}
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
            flags=self.rec["flags"],
            observations=self.evidence,
            direct=sorted(direct),
            carried=sorted(carried),
            review=sorted(review),
        )


def objective(t):
    k = t.key
    answer = compact(t.rec["answer_normalized"])
    wanted = compact(t.mat.get("answer", ""))
    bad = bool(t.lost)
    # A single-operation item exposes its result. A composite answer alone
    # cannot identify an intermediate step.
    skills = {
        "Q003": "like",
        "Q008": "like",
        "Q005": "distribute",
        "Q067": "minus",
        "Q068": "minus",
        "Q069": "addition",
        "Q070": "addition",
        "Q072": "product",
        "Q073": "quotient",
        "Q074": "quotient",
        "Q075": "power",
        "Q050": "constraint",
        "Q051": "constraint",
    }
    if k in skills:
        if (
            bad
            and k in {"Q073", "Q074", "Q072"}
            and not (
                re.fullmatch("-?[0-9]{1,6}", answer)
                and re.fullmatch("-?[0-9]{1,6}", wanted)
                and int(answer) == -int(wanted)
            )
        ):
            return
        t.mark(skills[k], 1, bad, None, "单项运算或直接作答的结果" + ("不符" if bad else "正确"))
    elif k == "Q041" and bad and re.fullmatch(r"x[<>≤≥]-?\d+", answer) and len(wanted) > 2:
        if answer[1] != wanted[1]:
            t.mark("flip", 1, True, None, "仅最终方向异常，过程不可见", indirect=True)
        if answer[2:] != wanted[2:]:
            t.mark("quotient", 1, True, None, "仅最终边界值异常，过程不可见", indirect=True)
    elif k in {"Q045", "Q047", "Q048"}:
        if not bad or "或" in answer:
            t.mark("join", 1, bad, None, "直接考查两个已有解集的交集")
        if k != "Q048" and (
            not bad or (re.sub("[<>≤≥]", "", answer) == re.sub("[<>≤≥]", "", wanted))
        ):
            t.mark("endpoint", 1, bad, None)
    elif k in {"Q004", "Q012", "Q017"}:
        t.mark("combine", 1, bad, None, "直接考查合并同类项")
    elif k == "Q010" and (not bad or (wanted.endswith("+6") and answer.endswith("-6"))):
        t.mark("bracket", 1, bad, None, "仅见去括号结果，未见中间过程", indirect=True)


def linear(t):
    k = t.key
    lines = t.lines
    text = t.text
    expansions = {"Q055", "Q056", "Q057", "Q058", "Q059", "Q061", "Q009", "Q015", "Q018"}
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
            if end == reference and reference and final:
                t.mark(
                    "copy",
                    3,
                    final != reference and final.replace("+", "-") == reference.replace("+", "-"),
                    len(lines),
                )
        if changed:
            idx, bad = changed
            a = vector(lines[idx - 1].replace("原式", "").strip("。"))
            b = next((v for s in lines[idx:] if (v := vector(s.strip("。")))), None)
            if a and b:
                t.mark("combine", 2, a != b, idx + 1)
                if a == b and bad:
                    t.carry(2, 3)
                if (
                    a != b
                    and k != "Q018"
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
        if re.search(r"[=≤]\d+$", first):
            t.mark("denominator", 1, not first.endswith(target), 1)
    if k == "Q025":
        if "3x-1+2x+1" in text:
            t.mark("distribute", 2, True, 2)
            if "5x=24" in text and "x=24/5" in text:
                t.carry(3)
        elif "5x-1=4" in text and "x=1" in text:
            t.carry(2, 3)
        if lost_numbers(t) == {3} and "x=5" in text and "检验" not in text and "验算" not in text:
            t.mark("check", 3, True, len(lines))
        return
    # Find intermediate equations and compare their solution sets over Q.
    seq = []
    for index, s in enumerate(lines, 1):
        expr = re.sub(
            r"^(去分母得|两边同乘\d+[：:]|去括号得|解得|移项得|合并得|所以|∴|解|得|[:：])+", "", s
        ).rstrip("。")
        if parsed := parse(expr):
            seq.append((index, parsed))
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
                point = 2 if k == "Q059" else 3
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
    if k in {"Q055", "Q056", "Q057", "Q058", "Q061", "Q062", "Q063", "Q022"} and len(seq) >= 2:
        for j, ((_, a), (pos, b)) in enumerate(zip(seq, seq[1:], strict=False)):
            if (
                j == len(seq) - 2
                and k != "Q057"
                and b.coefficient == 1
                and re.match("x[=<>≤≥]", lines[pos - 1])
            ):
                continue
            if k == "Q057" and j > 0:
                if equal(a, b):
                    t.carry(3)
                elif j == 1:
                    t.mark("transfer", 3, True, pos)
                continue
            if (
                k == "Q057"
                or (k == "Q062" and a.coefficient != b.coefficient)
                or (k == "Q055" and "x-9=" in lines[pos - 1])
            ):
                skill = "combine"
            else:
                skill = "transfer"
            if not any(e["skill"] == skill for e in t.evidence) or not equal(a, b):
                t.mark(skill, 2, not equal(a, b), pos)
            if equal(a, b):
                t.carry(2)
        if equal(seq[-2][1], seq[-1][1]) and seq[-1][1].coefficient == 1:
            t.carry(3)
    if k == "Q022" and len(seq) >= 2 and seq[-1][1].coefficient == 1:
        t.mark(
            "addition", 3, not equal(seq[-2][1], seq[-1][1]), len(lines), "按移项后的算式核对求和"
        )
    if k == "Q043" and "x<-" in text and 2 in lost_numbers(t):
        if any(e["skill"] == "flip" and e["verdict"] == "error" for e in t.evidence):
            t.carry(3)
    if k == "Q040":
        if "10-2" in text:
            t.mark("transfer", 1, True, 1)
            if "x≤8/3" in text:
                t.carry(2, 3)
        elif "空心" in text:
            t.mark("numberline", 3, True, len(lines))
        elif "x≥4" in text and "右" in text:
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
    for pos, s in enumerate(t.lines[:2], 1):
        found = re.findall(r"(?<![\dx-])x([<>≤≥])(-?\d{1,8})(?![/\d])", s)
        if not found:
            return
        op, value = found[-1]
        parts.append((op, int(value)))
        for _, coef, before, end, expected, actual in divisions(s.replace("。", "")):
            if coef >= 0:
                continue
            point = 1 if k == "Q046" else pos
            t.mark("flip", point, end != DIRECTION[before], pos)
            if abs(actual) == abs(expected):
                t.mark("quotient", point, actual != expected, pos)
        if k == "Q064" and pos == 1 and "2x-" in s:
            t.mark("distribute", 1, "2x-1<" in s, 1)
        if k == "Q065" and pos == 2:
            if "3x+1≥" in s:
                t.mark("distribute", 2, True, 2)
            elif "1+3" in s:
                t.mark("transfer", 2, True, 2)
            elif "3x+3" in s:
                t.mark("distribute", 2, False, 2)
        if pos == 1 and ((k == "Q046" and "3+1" in s) or (k == "Q049" and "2x≥2" in s)):
            t.mark("transfer", 1, True, pos)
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


def other(t):
    k = t.key
    text = t.text
    lost = lost_numbers(t)
    n = len(t.lines)
    if k in {"Q071", "Q076"}:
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
        if "相减" in text and "x=21" in text:
            t.mark("eliminate", 1, True, 2)
            if "42-y=7" in text and "y=35" in text:
                t.carry(2, 3)
        elif "相加" in text:
            t.mark("eliminate", 1, False, 2)
            t.mark("addition", 2, "7x=21" in text, 2, "检查消元后右侧的有理数加法")
            if "6-y=7" in text and "y=-1" in text:
                t.carry(3)
            if "-y=5" in text:
                t.mark("quotient", 3, "|y=5" in text, n)
            elif "y=7-2" in text:
                t.mark("back", 3, True, n, "回代变形中丢失未知数前的负号")
            elif "y=-5" in text:
                t.mark("back", 3, False, n)
    elif k == "Q066":
        if "12x" in text:
            t.mark("constraint", 1, "≥156" in text or "5×20" in text, 2)
            if ("7x≥56" in text and "至少8" in text) or ("12x≤56" in text and "最多4" in text):
                t.carry(2, 3)
            if "100-" in text:
                t.mark("distribute", 2, "100-x" in text, 3)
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
            if answer == reference:
                t.mark("unit", 3, False, None)
            elif 3 in lost and reference in {answer + "人", answer + "厘米"}:
                t.mark("unit", 3, True, None)
        if k == "Q006":
            t.mark("model", 1, "2×长+宽" in text or "周长=长+宽" in text, 1)
            if "3x+6" in text or (n == 3 and text.endswith(("2x+3", "2x+3。"))):
                t.carry(2, 3)
            if "2(2x+3)" in text:
                t.mark("distribute", 3, "4x+3" in text, n)
        elif "女生" in text:
            t.mark(
                "model",
                2 if lost == {2, 3} else 1,
                "2x+3" in text or "2(x-3)" in text or "全班(2x-3)" in text,
                1 if 1 in lost else 2,
            )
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
                t.carry(2)
        elif "2x=12" in text:
            t.mark("eliminate", 1, False, 1)
            t.mark("back", 2, "y=-3" in text, n)
    elif k == "Q031" and "y=" in text:
        t.mark("substitute", 1, "y=1-x" in text, 1)
        if "x=10" in text and "1-10=-9" in text:
            t.carry(2, 3)
        if not lost or lost == {3}:
            t.mark(
                "check_system", 3, not any(w in text for w in ("检验", "验算", "代回", "成立")), n
            )
    elif k in {"Q034", "Q036"}:
        if n >= 2:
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
        if "3x≥" in text:
            t.mark("constraint", 1, "60+18" in text or "3x≥60" in text and "18+" not in text, 1)
            if ("x≥26" in text and "至少26" in text) or ("x≥20" in text and "至少20" in text):
                t.carry(2, 3)
            if not lost or lost == {3}:
                t.mark("meaning", 3, not re.search(r"14(人|名)|整数", text), n)
    elif k == "Q054" and "x-20" in text:
        t.mark("constraint", 1, "x-20>5" in text, 1)
        if "25<x≤30" in text:
            t.carry(3)


def assess(rec, mat):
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
    return t.result()
