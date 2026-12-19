"""Local-only audit tables. No answer or working text is exported."""

import csv
import io
from collections import Counter, defaultdict

from .catalog import PLAN
from .skills import SKILLS


def encode(rows):
    out = io.StringIO(newline="")
    csv.writer(out).writerows(rows)
    return out.getvalue().encode("utf-8-sig")


def coverage(result):
    rows = [
        [
            "题目",
            "操作",
            "核查内容",
            "阶段",
            "答题次数",
            "满分作答次数",
            "正确",
            "错误",
            "间接疑点",
            "无法定位",
            "未观察到",
            "同题重做",
            "全题直接失分点",
            "全题连带失分点",
            "全题待核查点",
        ]
    ]
    for name, stage in [("正式", "formal"), ("合并", "combined")]:
        by_item = defaultdict(list)
        for r in result[stage]["attempts"]:
            by_item[r["material_id"]].append(r)
        for key, group in sorted(by_item.items()):
            skills = dict.fromkeys(PLAN.get(key, ()))
            for r in group:
                skills.update(dict.fromkeys(r["operations"]))
            # Item totals are deliberately shown only on the first line.
            for index, skill in enumerate(skills or ["result_only"]):
                counts = Counter(r["operations"].get(skill, "unobserved") for r in group)
                totals = [sum(len(r[f]) for r in group) for f in ("direct", "carried", "review")]
                rows.append(
                    [
                        key,
                        skill,
                        SKILLS[skill].label if skill in SKILLS else "仅核对题级结果",
                        name,
                        len(group),
                        sum(r["score"] == r["possible"] for r in group),
                        *(
                            counts[x]
                            for x in ("correct", "error", "indirect", "unresolved", "unobserved")
                        ),
                        sum(bool(r["repeat_of"]) for r in group),
                        *(totals if not index else ["", "", ""]),
                    ]
                )
    return encode(rows)


def review_list(result):
    rows = [
        [
            "节点",
            "题目",
            "学生",
            "记录",
            "待核查评分点",
            "核查原因",
            "间接疑点",
            "已有实际错误",
            "上次同题记录",
        ]
    ]
    for a in result["combined"]["attempts"]:
        hints = sorted({o["skill"] for o in a["observations"] if o["verdict"] == "indirect"})
        if a["review"] or hints:
            reason = (
                "评分与作答冲突"
                if "answer_review" in a["flags"]
                else (
                    "核对作答与过程完整性"
                    if {"missing_answer", "missing_process"} & set(a["flags"])
                    else "核实疑似操作"
                    if hints
                    else "核查未定位的评分点"
                )
            )
            rows.append(
                [
                    a["node_id"],
                    a["material_id"],
                    a["student_id"],
                    a["record_id"],
                    "、".join(a["review"]),
                    reason,
                    "、".join(hints),
                    "、".join(a["direct"]),
                    a["repeat_of"] or "",
                ]
            )
    return encode(rows)
