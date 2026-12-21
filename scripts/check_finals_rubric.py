"""Replay the public demonstration and produce a local, ID-linked evidence index."""

import csv
import io
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from knowflow.diagnosis.finals import verify  # noqa: E402
from knowflow.diagnosis.finals.audit import encode  # noqa: E402
from knowflow.diagnosis.finals.pipeline import encoded  # noqa: E402
from knowflow.diagnosis.finals.teaching import (  # noqa: E402
    CURRICULUM,
    EDGES,
    HINTS,
    PROBES,
    ROOT_HINTS,
    route,
)
from knowflow.io import finals  # noqa: E402
from knowflow.web.star_progress import star_diagnosis  # noqa: E402


def require(condition, check):
    if not condition:
        raise ValueError(check)


def curriculum(data):
    questions = {m["material_id"]: m for m in data["materials"] if m["kind"] == "question"}
    indicators = {i["indicator_id"] for i in data["indicators"]}
    require(len(questions) == 76 and len(indicators) == 11, "unexpected public curriculum")
    for e in EDGES.values():
        require(
            {e["source"], e["target"]} <= indicators and set(e["questions"]) <= questions.keys(),
            "edge reference",
        )
    steps = CURRICULUM["steps"]
    points = {p["point_id"] for q in range(55, 67) for p in questions[f"Q{q:03}"]["rubric"]}
    require(
        points == steps.keys()
        and len(points) == 36
        and all(set(v) <= indicators for v in steps.values()),
        "step coverage",
    )
    for point, roots in steps.items():
        target = questions[point.split("P")[0]]["indicator_ids"][0]
        require(all(route(r, target, point) for r in roots), "step without evidence path")
    for e in EDGES.values():
        for q in e["questions"]:
            scope = {k for p in questions[q]["rubric"] for k in steps.get(p["point_id"], ())}
            if scope:
                require(
                    {e["source"], e["target"]} <= scope | set(questions[q]["indicator_ids"]),
                    "composite step does not cover both indicators",
                )
    return dict(
        dataset_id=data["dataset_id"],
        indicators=data["indicators"],
        questions={
            q: {k: m[k] for k in ("indicator_ids", "involved_indicator_ids")}
            for q, m in questions.items()
        },
        **CURRICULUM,
    )


def audit(data, result):
    changes = result["changes"]
    rows = {(c["student_id"], c["skill"]): c for c in changes}
    require(len(rows) == len(changes), "duplicate recommendation")
    checked = 0
    csv_out = io.StringIO(newline="")
    table = csv.writer(csv_out)
    table.writerow(
        [
            "诊断表行",
            "学生",
            "操作",
            "根因指标",
            "原判",
            "补充后",
            "依据编号",
            "调整",
            "教材及题目",
            "复盘题",
            "自编编号",
            "自编题",
            "先后关系",
            "返回题",
            "理由",
            "提示一",
            "提示二",
            "独立完成",
            "再次出错",
            "过程不足",
        ]
    )
    for s in result["formal"]["students"]:
        sid = s["student_id"]
        report = star_diagnosis(data, sid, with_report=True)["student_report"]
        seen = {
            r["material_id"]
            for r in finals.records(data, stage="combined", view="audit", student_id=sid)
        }
        for item in report["items"]:
            ref = rows[sid, item["skill"]]
            require(
                all(item[k] == v for k, v in ref.items() if k != "student_id"), "report vs export"
            )
            questions = {q for q in item["materials"] if q.startswith("Q")}
            require(
                all(report["practice_questions"].get(q, "").strip() for q in questions),
                "missing stem",
            )
            require(
                all(len(p["indicators"]) == 1 or p["edge_ids"] for p in item["paths"]),
                "unlinked evidence",
            )
            if (item["after"] or item["before"]) in {"待核实", "无法判断", "持续存在"}:
                plan = item["plan"]
                require(questions - seen or plan["probe"], "only previously seen items")
                require(set(plan["reused"]) == questions & seen, "incorrect replay label")
                require(not plan["return_to"] or plan["return_to"] in seen, "return target")
            checked += 1
    require(checked == len(rows), "missing student plan")
    for n, c in enumerate(changes, 2):
        p = c["plan"] or {}
        probe = p.get("probe") or {}
        b = p.get("branches", {})
        table.writerow(
            [
                n,
                c["student_id"],
                c["skill"],
                c["root_indicator"],
                c["before"],
                c["after"],
                "、".join(c["evidence_ids"]),
                c["action_after"] or c["action_before"],
                "、".join(c["materials"]),
                "、".join(p.get("reused", [])),
                probe.get("id"),
                probe.get("prompt"),
                " → ".join(p.get("route", [])),
                p.get("return_to"),
                p.get("reason"),
                *p.get("hints", ["", ""]),
                b.get("independent"),
                b.get("repeat_error"),
                b.get("uncertain"),
            ]
        )
    return csv_out.getvalue().encode("utf-8-sig")


def cases(result, course):
    f = result["formal"]
    pair = next(p for p in f["pairs"] if p["same_items_and_scores"] and p["has_prerequisite"])
    ids = {s["student_id"] for s in pair["sides"]}
    changes = result["changes"]
    third = max(
        (
            c
            for c in changes
            if c["student_id"] not in ids
            and c["before"] in {"待核实", "无法判断"}
            and c["after"] == "持续存在"
        ),
        key=lambda c: (c["before"] == "待核实", c["counts"]["supplement"]["opportunities"]),
    )
    group = next(
        g
        for g in f["comparisons"]
        if g["rate_gap"] <= 0.05
        and g["node_id"] == pair["node_id"]
        and g["theme_id"] == pair["theme_id"]
    )
    records = {a["record_id"]: a for a in result["combined"]["attempts"]}
    topics = {i["indicator_id"]: i for i in course["indicators"]}
    lines = [
        "# 三名学生与两个班的证据索引",
        "",
        "公开模拟数据，仅供队内复核。表头按第 1 行计。点击教师端个人诊断的题号查看原答和评分点。正式成绩固定，补充只改变证据。",
        "",
        f"## 同题同分 · {pair['node_id']} · {pair['theme_id']}",
        "",
    ]

    def describe(sid, skill, stage):
        row, c = next(
            (n, c)
            for n, c in enumerate(changes, 2)
            if c["student_id"] == sid and c["skill"] == skill
        )
        i = next(
            i
            for s in result[stage]["students"]
            if s["student_id"] == sid
            for i in s["issues"]
            if i["skill"] == skill
        )
        t = topics[i["root_indicator"]]
        lines.extend(
            [
                f"**诊断结果表第 {row} 行**　{i['category']}。{i['explanation']}",
                "",
                f"- 要求　{t['description']}（{i['root_indicator']}，{t['standard_id']}，教材{t['textbook_pages']}）",
                f"- 排查　{i['alternative']} 对照记录 {'、'.join(i['support_ids']) or '暂无'}。",
            ]
        )
        for path in i["paths"]:
            a = records[path["record_id"]]
            obs = next(
                o
                for o in a["observations"]
                if o["skill"] == skill
                and o["verdict"] == "error"
                and o["point_id"] == path["point_id"]
            )
            pos = f"过程第 {obs['line']} 行" if obs["line"] else "单项结果"
            lines.append(
                f"- {a['node_id']} · {a['record_id']} · {a['material_id']}（{a['score']}/{a['possible']}）"
                f"　{pos}，实错 {path['point_id']}，该题连带失分 {'、'.join(a['carried']) or '无'}。"
                f"{' → '.join(path['indicators'])}。{path['relation']}。"
            )
        p = i["plan"]
        lines.extend(["", f"**建议**　{i['action']}。{p['reason']}", ""])
        if p["probe"]:
            lines.append(f"- 团队自编 {p['probe']['id']}　{p['probe']['prompt']}")
        lines.extend(
            [
                f"- 配套材料　{'、'.join(i['materials'])}。按顺序先独立试做，第二题供复核。",
                f"- 提示一　{p['hints'][0]}",
                "- 提示二　" + p["hints"][1],
                "- 独立完成　" + p["branches"]["independent"],
                "- 仍错　" + p["branches"]["repeat_error"],
                "- 过程不足　" + p["branches"]["uncertain"],
                "",
            ]
        )

    for s in pair["sides"]:
        lines.extend([f"### {s['student_id']}　主题得分 {s['score']}/{s['possible']}", ""])
        describe(s["student_id"], s["causes"][0]["skill"], "formal")
    lines.extend(
        [
            f"## {third['student_id']} · {third['before']} → {third['after']}",
            "",
            f"正式阶段　{third['explanation_before']} 原建议为{third['action_before']}。材料 {'、'.join(third['materials_before'])}。",
            "",
            f"补充后　{third['explanation_after']} 新依据 {'、'.join(third['added_ids'])}。",
            "",
        ]
    )
    describe(third["student_id"], third["skill"], "combined")
    lines.extend(
        [
            f"## 两班同主题 · {group['node_id']} · {group['theme_id']}",
            "",
            f"得分率相差 {group['rate_gap'] * 100:.2f} 个百分点。每班按出现该错误的人数排序，次数用于同人数时排序。只在可观察的操作上计错。",
            "",
        ]
    )
    for s in group["sides"]:
        cause = s["causes"][0]
        prompts = HINTS.get(cause["skill"], ROOT_HINTS[cause["root_indicator"]])
        lines.extend(
            [
                f"### {s['class_id']}　{s['score']}/{s['possible']}（{s['rate']:.2%}）",
                "",
                f"优先讲评　{cause['label']}。{' '.join(prompts)}",
                "",
            ]
        )
        for c in s["causes"][:3]:
            lines.append(
                f"- {c['label']}　{c['affected']}/{c['students']} 人，错 {c['errors']}/{c['opportunities']} 次。"
                f"可查记录 {'、'.join(c['error_ids'][:3]) or '无错误'}。"
            )
        lines.append("")
    lines.extend(
        [
            "## 复核边界",
            "",
            "操作次数按作答和操作去重。只统计明确正误，提示后完成、重做和单次正确不能证明迁移。"
            "前置关系由团队编制，仍需教师复核。模拟记录不支持真实教学增益结论。",
            "",
        ]
    )
    return "\n".join(lines).encode()


def teaching_materials(result, course):
    names = {i["indicator_id"]: i["description"] for i in course["indicators"]}
    links = [
        [
            "前置",
            "前置要求",
            "目标",
            "目标要求",
            "适用范围",
            "题号",
            "依据及切片页码",
            "核查说明",
            "正式路径使用次数",
            "合并路径使用次数",
            "审核边界",
        ]
    ]
    counts = [
        Counter(
            e
            for s in result[stage]["students"]
            for issue in s["issues"]
            for path in issue["paths"]
            for e in path["edge_ids"]
        )
        for stage in ("formal", "combined")
    ]
    for e in course["edges"]:
        a, b = e["source"], e["target"]
        links.append(
            [
                a,
                names[a],
                b,
                names[b],
                e["scope"],
                "、".join(e["questions"]),
                e["basis"],
                e["reason"],
                *(c[e["id"]] for c in counts),
                "已核对教材和题型，待教师签字",
            ]
        )
    keys = [
        [
            "登记编号",
            "来源",
            "根因或待查指标",
            "题干",
            "教材切片页码",
            "提示一",
            "提示二",
            "教师参考解答",
            "给分与复查要点",
            "正式引用次数",
            "当前引用次数",
        ]
    ]
    usage = [
        Counter(c["skill"] for c in result["changes"] if c[key] and c[key]["probe"])
        for key in ("plan_before", "plan")
    ]
    for skill, p in PROBES.items():
        require(p["root"] in names, "probe indicator")
        keys.append(
            [
                "KF-" + skill,
                "团队自编",
                p["root"],
                p["prompt"],
                p["basis"],
                *p["hints"],
                p["solution"],
                p["check"],
                *(u[skill] for u in usage),
            ]
        )
    return {"前置关系教学复核.csv": encode(links), "自编补测题教师核验表.csv": encode(keys)}


def main():
    base = ROOT / "artifacts" / "diagnosis" / finals.PUBLIC
    data = finals.run(finals.PUBLIC, verify=True)
    result = verify(data, base)
    course = curriculum(data)
    outputs = {
        **teaching_materials(result, course),
        "学习要求与指标前置.json": encoded(course),
        "个性化建议核验.csv": audit(data, result),
        "三人两班证据索引.md": cases(result, course),
    }
    dest = base / "公开批核验"
    dest.mkdir(exist_ok=True)
    for name, content in outputs.items():
        (dest / name).write_bytes(content)
    print(
        "Public rubric checks OK:", len(result["changes"]), "rows,", len(course["edges"]), "edges"
    )


if __name__ == "__main__":
    main()
