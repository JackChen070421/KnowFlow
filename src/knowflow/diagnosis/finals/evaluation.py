"""Raw-exports assessment. Preserve the issued schemas and public diagnostic pipeline."""

import csv
import hashlib
import io
import json
import re
from collections import Counter, defaultdict
from fractions import Fraction

from knowflow.io.finals_input import prepare_exports

from .algebra import movement, parse, vector
from .profiles import diagnose
from .steps import assess

ANSWER = "作答事件编号 学生编号 作答班级 节点编号 材料编号 计入状态 得分 满分 学生作答 解答过程 评分点得分 来源 处理说明".split()
DIAG = "学生编号 失分指标 根因指标 错因说明 出现情况 依据作答事件编号 建议或补测材料编号".split()


def frequency(seen, errors):
    if errors >= 2:
        return "多次出现"
    return "偶尔出现" if errors == 1 and seen >= 3 else "记录不足"


def crosscheck(t):
    """Additional checks on visible work, with no reconstructed student answers."""
    if t.key in {"Q006", "Q014"} and not t.rec["answer_normalized"]:
        # No standalone answer column in the scan. Check only an explicit final expression.
        ref = t.mat["answer"]
        for unit in ("人", "厘米"):
            if ref.endswith(unit):
                last = t.lines[-1].rstrip("。")
                if last.endswith(ref):
                    t.mark("unit", 3, False, len(t.lines))
                elif last.endswith(ref.removesuffix(unit)) and unit not in last:
                    t.mark("unit", 3, True, len(t.lines))
    if t.key in {"Q031", "Q057"}:
        # A line may contain both the transformed equation and its solution.
        equations = [
            (i, s)
            for i, line in enumerate(t.lines, 1)
            for s in re.split("[，,]", line.rstrip("。"))
            if parse(s)
        ]
        for (_, a), (i, b) in zip(equations, equations[1:], strict=False):
            bad = movement(a, b)
            left, right = a.split("=") if "=" in a else ("", "")
            if left and right and "=" in b:
                c, d = b.split("=")
                # Check simultaneous transfer of a constant and an x term.
                if (
                    vector(left)[-1]
                    and vector(right)[0]
                    and not vector(c)[-1]
                    and not vector(d)[0]
                    and vector(c)[0] == vector(left)[0] + vector(right)[0]
                    and vector(d)[-1] == vector(left)[-1] + vector(right)[-1]
                ):
                    bad = True
            if bad is not None:
                t.mark("transfer", 2 if t.key == "Q031" else 3, bad, i)
        if t.key == "Q031" and "y=x-1" in t.text:
            x = re.search(r"(?:^|[|，,])x=(-?\d+(?:/\d+)?)(?=[|，,。]|$)", t.text)
            y = re.search(r"(?:^|[|，,])y=(-?\d+(?:/\d+)?)(?=[|，,。]|$)", t.text)
            if x and y and all(not m[1].endswith("/0") for m in (x, y)):
                try:
                    good = Fraction(y[1]) == Fraction(x[1]) - 1
                except (ValueError, ZeroDivisionError):
                    return
                t.mark("back", 3, not good, t.text.count("|", 0, y.end()) + 1)
                if good and any(
                    o["verdict"] == "error" and o["skill"] == "transfer" for o in t.evidence
                ):
                    t.carry(3)
    if t.key == "Q036" and "x+y=10" in t.text and "2x+4y=26" in t.text:
        for i, s in enumerate(t.lines, 1):
            if "①×2" not in s:
                continue
            m = re.search(r"(?<![\dx])(-?\d+)y=(-?\d+)$", s)
            if m:
                # For the written model, subtracting twice the count equation gives 2y=6.
                t.mark("eliminate", 2, int(m[1]) * 3 != int(m[2]), i)


def check_output(answers, diagnoses, materials, topics):
    owners = {}
    for r in answers:
        if (
            len(r) != len(ANSWER)
            or r[0] in owners
            or r[0] != "-".join([r[1], r[3], r[4]])
            or r[4] not in materials
            or not r[11]
            or r[5] not in ("计入", "不计入")
        ):
            raise ValueError("bad event")
        eligible = r[5] == "计入"
        if eligible != (r[6] != "") or eligible and not 0 <= int(r[6]) <= int(r[7]):
            raise ValueError("bad score")
        if r[10]:
            points = r[10].split("；")
            if (
                not eligible
                or sum(int(x.split("=")[1]) for x in points) != int(r[6])
                or any(not x.startswith(r[4] + f"P{i}=") for i, x in enumerate(points, 1))
            ):
                raise ValueError("point mismatch")
        if r[3].startswith("H") and int(r[7]) > 1 and r[10]:
            raise ValueError("practice point allocation")
        owners[r[0]] = r[1] if eligible else None
    for row in diagnoses:
        sid, loss, root, reason, level, refs, plan = row
        if (
            not all(row)
            or set(loss.split("、")) - set(topics)
            or root not in topics
            or level not in {"多次出现", "偶尔出现", "记录不足"}
            or set(plan.split("、")) - set(materials)
            or any(owners.get(r) != sid for r in refs.split("、"))
        ):
            raise ValueError("invalid diagnostic evidence, student, or scope")


def csv_bytes(header, rows):
    buf = io.StringIO(newline="")
    w = csv.writer(buf)
    w.writerow(header)
    w.writerows(rows)
    return buf.getvalue().encode("utf-8-sig")


def event_order(event):
    return event["student_id"], event["submitted_at"], event["record_id"]


def exported_issue(issue):
    return (
        not issue["skill"].startswith("review.")
        and bool(issue["loss_indicators"])
        and issue["category"] != "未发现问题"
    )


def evaluate(archive):
    headers, catalog, topics, events, stats = prepare_exports(archive)
    if headers != [ANSWER, DIAG]:
        raise ValueError("unexpected evaluation templates")
    by_student = defaultdict(list)
    exposures = defaultdict(list)
    seen = {}
    records = []
    for event in sorted(events, key=event_order):
        sid = event["student_id"]
        if not event["absent"]:
            exposures[sid].append(event)
        records.append(event["output"])
        if event["score"] is None:
            continue
        mid = event["material_id"]
        tr = assess(event, catalog[mid], crosscheck=crosscheck)
        tr["repeat_of"] = seen.get((sid, mid))
        seen[sid, mid] = event["record_id"]
        by_student[sid].append(tr)
        if event["node_id"].startswith("N"):
            for k in ("direct", "carried", "review"):
                stats["exam_" + k] += len(tr[k])
        if event["score"] < event["max_score"] and not any(
            o["verdict"] == "error" for o in tr["observations"]
        ):
            stats["not_attributed"] += 1
    cases = []
    guide = []
    errors = Counter()
    for sid, attempts in by_student.items():
        for issue in diagnose(
            attempts,
            catalog,
            topics,
            exposures[sid],
        ):
            skill = issue["skill"]
            # A missing process, unmatched final answer or context alone is not a cause.
            if not exported_issue(issue):
                continue
            n, e = issue["opportunities"], issue["errors"]
            level = frequency(n, e)
            proof = list(dict.fromkeys(issue["evidence_ids"] + issue["support_ids"]))
            text = issue["explanation"]
            if not e:
                text = (
                    "待核实线索："
                    + issue["label"]
                    + "。现有证据不足以确定原因。"
                    + f"直接观察{n}次，证实错误0次，另有{len(issue['hint_ids'])}次疑点。"
                )
            if issue["category"] == "已改正":
                text += "最近节点已改正，后续观察保持情况。"
            if issue["error_ids"]:
                text += "实错事件：" + "、".join(issue["error_ids"]) + "。"
            cases.append(
                [
                    sid,
                    "、".join(issue["loss_indicators"]),
                    issue["root_indicator"],
                    text,
                    level,
                    "、".join(proof),
                    "、".join(issue["materials"]),
                ]
            )
            stats[level] += 1
            stats["references"] += len(proof)
            errors[skill] += e
            for p in issue["paths"]:
                if len(p["indicators"]) > 1:
                    stats["cross"] += 1
                    if not p["edge_ids"]:
                        stats["unmapped_paths"] += 1
            guide.append(
                dict(
                    row=len(cases) + 1,
                    skill=skill,
                    opportunities=n,
                    errors=e,
                    category=issue["category"],
                    path=issue["paths"],
                    action=issue["action"],
                    plan=issue["plan"],
                )
            )
    stats["diagnoses"] = len(cases)
    stats["diagnosed_students"] = len({r[0] for r in cases})
    stats["rows"] = len(records)
    stats["included"] = sum(r[5] == "计入" for r in records)
    stats["operation_errors"] = sum(errors.values())
    check_output(records, cases, catalog, topics)
    tables = {
        "作答记录表.csv": csv_bytes(ANSWER, records),
        "诊断结果表.csv": csv_bytes(DIAG, cases),
    }
    audit = dict(
        dataset="finals-eval",
        source_sha256=hashlib.sha256(archive.read_bytes()).hexdigest(),
        stats=stats,
        sha256={k: hashlib.sha256(v).hexdigest() for k, v in tables.items()},
        errors=errors,
    )

    def serialize(value):
        return json.dumps(value, ensure_ascii=False, indent=2, sort_keys=True).encode()

    return {
        **tables,
        "复验摘要.json": serialize(audit),
        "教学路径核查.json": serialize(guide),
    }, stats
