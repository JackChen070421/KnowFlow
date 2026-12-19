"""Local human-readable audit index. Original student work remains in the canonical batch."""

from collections import Counter

from .skills import SKILLS


def percent(x):
    return "无评分" if x is None else f"{x:.2%}"


def metric(m):
    return f"{m['score']}/{m['possible']}（{percent(m['rate'])}）" if m["possible"] else "无评分"


def report(result):
    f = result["formal"]
    changes = result["changes"]
    lines = [
        f"# 任务 2 · 诊断核查摘要 · {f['dataset_id']}",
        "",
        "仅供队内核查。正式成绩取 N01 和 N02 的最新有效评分，班级得分率为总得分除以相应总满分。N03 只增加证据，不能证明教学增益。",
        "",
        "## 数据处理与判断边界",
        "",
    ]
    repeats = result["combined"]["quality"]["repeat_counts"]
    for name in ("formal", "supplement"):
        repeated = repeats["N03"] if name == "supplement" else repeats["N01"] + repeats["N02"]
        q = result["combined"]["quality"][name]
        lines.append(
            f"- {name}　原始 {q.get('rows', 0)} 条，旧版本 {q.get('superseded', 0)} 条，"
            f"隔离 {q.get('quarantined', 0)} 条，待评分 {q.get('pending', 0)} 条，未作答 {q.get('not_attempted', 0)} 条，"
            f"纳入 {q.get('included', 0)} 条，其中再次作答同题 {repeated} 条。"
        )
    for a in result["combined"]["quality"]["audit"]:
        if a["decision"] == "quarantined":
            lines.append(
                f"- 隔离 {a['record_id']}　{'、'.join(a['flags'])}，见原表逻辑行 {a['source_row']}。"
            )
    for key, title in [("formal", "正式"), ("combined", "含补充")]:
        stage = result[key]
        counts = Counter(i["category"] for s in stage["students"] for i in s["issues"])
        lost = [
            sum(len(a[field]) for a in stage["attempts"])
            for field in ("direct", "carried", "review")
        ]
        lines += [
            "",
            f"{title}阶段共 {len(stage['students'])} 名学生。失分点中，直接定位 {lost[0]} 个，"
            f"连带失分 {lost[1]} 个，待核查 {lost[2]} 个。诊断条数按学生和同类操作去重。",
            "",
            "、".join(f"{k} {v} 条" for k, v in sorted(counts.items())) or "未发现问题",
        ]
    lines += [
        "",
        "见 [逐题核查](逐题核查.csv) 与 [待复核明细](待复核明细.csv)。重做按同一学生此前有效的同题记录标记，不能证明新题迁移。题级失分数仅列在该题第一行。",
        "",
        "## 同分或近分案例候选",
        "",
    ]
    for p in f["pairs"][:3]:
        lines.append(
            f"### {p['node_id']} · {p['theme_id']} · "
            + ("同题逐题同分" if p["same_items_and_scores"] else "主题得分率接近")
        )
        lines.append("")
        for side in p["sides"]:
            sid = side["student_id"]
            cause = side["causes"][0]
            s = next(s for s in f["students"] if s["student_id"] == sid)
            issue = next(i for i in s["issues"] if i["skill"] == cause["skill"])
            lines.extend(
                [
                    f"- {sid}　{metric(side)}。主题内主要错误为{cause['label']}，"
                    f"本主题可观察 {cause['opportunities']} 次、错 {cause['errors']} 次。"
                    f"跨题判断为{issue['category']}，根因指标 {issue['root_indicator']}。"
                    f"依据 {'、'.join(issue['error_ids'])}。{issue['alternative']} "
                    f"对照记录 {'、'.join(issue['support_ids']) or '暂无'}。"
                    f"候选材料 {'、'.join(issue['materials'])}。"
                ]
            )
        lines.append("")
    lines += [
        "## 班级比较",
        "",
        "同一主题内按实际出错学生数排序。分母只包括可观察该步骤的学生。讲评重点是候选方向，需对照共同题目和不同班的覆盖情况。",
        "",
    ]
    for group in f["comparisons"]:
        lines += [
            f"### {group['node_id']} · {group['theme_id']} · 相差 {group['rate_gap'] * 100:.2f} 个百分点",
            "",
        ]
        left, right = group["sides"]
        for side in [left, right]:
            items = [
                f"{c['label']} {c['affected']}/{c['students']} 人"
                for c in side["causes"]
                if c["affected"]
            ]
            lines.append(
                f"- {side['class_id']}　{metric(side)}，{side['students']} 人有评分。"
                + ("、".join(items[:3]) or "暂无明确错因")
            )
        lines += [
            "",
            "| 共同题 | 错因 | "
            + left["class_id"]
            + " 错误人数/答题人数 | "
            + right["class_id"]
            + " 错误人数/答题人数 |",
            "| --- | --- | --- | --- |",
        ]
        for mid in sorted(left["items"].keys() & right["items"].keys()):
            g, h = left["items"][mid], right["items"][mid]

            def counts(item):
                return {c["skill"]: c["affected"] for c in item["causes"] if c["affected"]}

            a, b = counts(g), counts(h)
            for skill in sorted(a.keys() | b.keys()):
                lines.append(
                    f"| {mid} | {SKILLS[skill].label} | {a.get(skill, 0)}/{g['students']} | {b.get(skill, 0)}/{h['students']} |"
                )
        lines.append("")
    lines += [
        "## 补充记录前后",
        "",
        "仅列有补充记录的学生涉及的诊断。其余学生的后判栏留空。",
        "",
        "| 学生 | 问题 | 原判断 | 后判断 | 变化 | 新增证据 | 后续安排 |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    for c in changes:
        if c["after"]:
            label = SKILLS[c["skill"]].label if c["skill"] in SKILLS else c["skill"]
            extra = c["counts"]["supplement"]
            lines.append(
                f"| {c['student_id']} | {label} | {c['before']} | {c['after']} | {c['change']} | "
                f"新增{extra['opportunities']}次、错{extra['errors']}次。{'、'.join(c['added_ids']) or '无同类新记录'} | {c['action_after']} |"
            )
    lines += [
        "",
        "## 个人画像索引",
        "",
        "| 学生 | 班级 | N01 | N02 | 持续存在的主要问题 | 需核实或无法判断的项数 |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for s in f["students"]:
        labels = [i["label"] for i in s["issues"] if i["category"] == "持续存在"]
        count = sum(i["category"] in ("待核实", "无法判断") for i in s["issues"])
        lines.append(
            f"| {s['student_id']} | {s['class_id']} | {metric(s['nodes']['N01'])} | "
            f"{metric(s['nodes']['N02'])} | {'、'.join(labels) or '暂无'} | {count} |"
        )
    lines += [
        "",
        "## 人工复核入口",
        "",
        "在 formal.json 或 combined.json 的 attempts 中按记录编号查 observations、direct、carried 和 review。"
        "line 指向同批 dataset.json 的 process_lines（从 1 开始）。没有过程时只引用评分点。以下记录不把待核查的失分点算作独立错因。",
        "",
    ]
    for a in result["combined"]["attempts"]:
        if a["review"]:
            lines.append(
                f"- {a['student_id']} · {a['record_id']}　{'、'.join(a['review'])}　"
                + (
                    "评分与答案冲突，优先核查"
                    if "answer_review" in a["flags"]
                    else "请核对解答过程和评分要求"
                )
            )
    return "\n".join(lines) + "\n"
