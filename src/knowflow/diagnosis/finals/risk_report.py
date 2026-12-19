"""Human-facing diagnostics from the stage-specific risk snapshots."""

from collections import Counter

from .audit import encode
from .risk import SWEEP
from .skills import SKILLS

STAGES = (("formal", "正式"), ("combined", "含补充"))
CATEGORIES = ("持续存在", "偶发", "已改正", "待核实", "无法判断", "未发现问题")
STATUS = {
    "no_observation": "无明确观察",
    "one_observation": "仅观察一次",
    "no_error": "无明确错误",
    "corrected": "已改正规则固定",
}


def index(view):
    return {(r["student_id"], r["skill"]): r for r in view["estimates"]}


def label(key):
    return SKILLS[key].label if key in SKILLS else key.split(".")[1] + " 失分步骤待核实"


def reason(item):
    if item is None:
        return "本阶段没有相关证据"
    test = item["sensitivity"]
    if test["status"] != "tested":
        return STATUS[test["status"]]
    if test["agreement"] == 1:
        return "18 组均同判"
    return "、".join(f"{name} {n} 组" for name, n in test["counts"].items())


def priority(item):
    if not item or not item["summary"]["opportunities"]:
        return "先补充可核对的步骤"
    summary = item["summary"]
    test = item["sensitivity"]
    if item["category"] == "已改正":
        last = item["by_node"][max(item["by_node"])]
        if last["repeat_count"] == last["opportunities"]:
            return "仅见原题改正，建议新题复核"
        return "已有不同题目，继续观察保持情况"
    if summary["distinct_items"] == 1:
        return "仅有一道题的证据，建议用变式核验"
    if test["agreement"] is not None and test["agreement"] < 1:
        return "分类随阈值变化，复核后再调整练习"
    if not summary["errors"] and item["category"] == "待核实":
        return "保留间接疑点，核对过程"
    return "沿用原教学安排"


def pair_table(result):
    views = [index(result["risk"][key]) for key, _ in STAGES]
    header = ["学生", "根因指标", "操作", "核查项目", "正式判断", "补充后判断", "变化"]
    fields = [
        "观察次数",
        "错误次数",
        "独立题数",
        "同题重做",
        "加权观察量",
        "加权错误量",
        "等权错误率均值",
        "加权错误率均值",
        "90%下限",
        "90%上限",
        "错误率超过一半的后验概率",
        "分类一致率",
        "阈值试验",
    ]
    rows = [header + [name + f for _, name in STAGES for f in fields] + ["复核提示"]]
    for change in result["changes"]:
        sid, k = change["student_id"], change["skill"]
        row = [
            sid,
            change["root_indicator"],
            k,
            label(k),
            change["before"],
            change["after"],
            change["change"],
        ]
        before, after = [lookup.get((sid, k)) for lookup in views]
        for item in [before, after]:
            if not item:
                row.extend([0] * 6 + [None] * 6 + [reason(item)])
                continue
            s = item["summary"]
            w = s["weighted"]
            values = (
                [s["equal"]["mean"], w["mean"], *w["interval90"], w["probability_above_half"]]
                if w
                else [None] * 5
            )
            row.extend(
                [
                    s["opportunities"],
                    s["errors"],
                    s["distinct_items"],
                    s["repeat_count"],
                    s["weighted_opportunities"],
                    s["weighted_errors"],
                    *values,
                    item["sensitivity"]["agreement"],
                    reason(item),
                ]
            )
        rows.append([*row, priority(after)])
    return encode(rows)


def sensitivity_table(risk):
    rows = [
        [
            "阶段",
            "最低观察次数",
            "错误率严格超过（%）",
            "最近连续错误次数",
            "是否默认",
            "全部诊断",
            "参与测试",
            "改判数",
            "参与项目改判率",
            *CATEGORIES,
        ]
    ]
    for stage, name in STAGES:
        view = risk[stage]
        tested = sum(
            e["in_diagnosis"] and e["sensitivity"]["status"] == "tested" for e in view["estimates"]
        )
        for s in view["scenarios"]:
            args = [s["minimum"], s["error_percent"], s["recent"]]
            rows.append(
                [
                    name,
                    *args,
                    "是" if args == [3, 50, 1] else "否",
                    sum(s["categories"].values()),
                    tested,
                    s["changed"],
                    round(s["changed"] / tested, 8) if tested else None,
                    *(s["categories"].get(c, 0) for c in CATEGORIES),
                ]
            )
    return encode(rows)


def repeat_table(risk):
    rows = [
        [
            "阶段",
            "学生",
            "操作",
            "判断类别",
            "观察次数",
            "重做次数",
            "不同题数",
            "配置权重下均值",
            *(f"重做权重{w}的均值" for w in SWEEP),
            "重做依据",
        ]
    ]
    for stage, name in STAGES:
        for e in risk[stage]["estimates"]:
            s = e["summary"]
            if not e["in_diagnosis"] or not s["repeat_count"]:
                continue
            ids = "、".join(v["record_id"] for v in e["evidence"] if v["kind"] != "first")
            rows.append(
                [
                    name,
                    e["student_id"],
                    e["skill"],
                    e["category"],
                    s["opportunities"],
                    s["repeat_count"],
                    s["distinct_items"],
                    s["weighted"]["mean"],
                    *e["repeat_sweep"],
                    ids,
                ]
            )
    return encode(rows)


def pct(x):
    return "—" if x is None else f"{x:.2%}"


def score(x):
    return "—" if x is None else f"{x:.6f}"


def _stage(view, name):
    issues = [i for i in view["estimates"] if i["in_diagnosis"]]
    counts = Counter(i["sensitivity"]["status"] for i in issues)
    tested = counts["tested"]
    sensitive = [
        i
        for i in issues
        if i["sensitivity"]["status"] == "tested" and i["sensitivity"]["agreement"] < 1
    ]
    repeated = [i for i in issues if i["summary"]["repeat_count"]]
    n = len(issues) - counts["no_observation"]
    lines = [
        f"### {name}阶段",
        "",
        f"- 共 {len(issues)} 项诊断，其中 {n} 项有明确正误，{counts['no_observation']} 项无充分观察，不给出概率。",
        f"- 参与阈值试验 {tested} 项。{tested - len(sensitive)} 项在全部设定下同判，{len(sensitive)} 项随设定改变。",
        "- 未参与试验的项目按原因统计，"
        + "，".join(f"{text} {counts[key]} 项" for key, text in STATUS.items())
        + "。",
        f"- 有 {len(repeated)} 项诊断含重做，重做记录数按题目计，同一题可能提供多类操作证据。",
    ]
    if repeated:
        biggest = max(
            repeated,
            key=lambda i: abs(i["summary"]["weighted"]["mean"] - i["summary"]["equal"]["mean"]),
        )
        s = biggest["summary"]
        lines.append(
            f"- 重做降权影响最大的是 {biggest['student_id']} 的“{label(biggest['skill'])}”。预估错误率从等权的 {pct(s['equal']['mean'])} 变为加权的 {pct(s['weighted']['mean'])}。"
        )
    lines += [
        "",
        "单独改变一个条件，其余保持默认。",
        "",
        "| 最低观察次数 | 错误率严格超过 | 最近连续出错 | 改判项数 |",
        "|---:|---:|---:|---:|",
    ]
    for sc in view["scenarios"]:
        m, p, r = (sc[k] for k in ("minimum", "error_percent", "recent"))
        if sum((m != 3, p != 50, r != 1)) == 1:
            lines.append(f"| {m} | {p}% | {r} | {sc['changed']} |")
    if sensitive:
        lines += [
            "",
            "以下优先列出涉及“持续存在”的判断，再按一致率和学生编号排序，最多列五项。",
            "",
            "| 学生 | 核查项目 | 错误/观察 | 原判 | 18 组分类结果 |",
            "|---|---|---:|---|---|",
        ]
        for i in sorted(
            sensitive,
            key=lambda i: (
                "持续存在" not in i["sensitivity"]["counts"],
                i["sensitivity"]["agreement"],
                i["student_id"],
            ),
        )[:5]:
            s = i["summary"]
            lines.append(
                f"| {i['student_id']} | {label(i['skill'])} | {s['errors']}/{s['opportunities']} | {i['category']} | {reason(i)} |"
            )
    return lines + [""]


def _change_table(result):
    before = index(result["risk"]["formal"])
    after = index(result["risk"]["combined"])
    lines = [
        "## 补充测验带来的新证据",
        "",
        "每格依次表示错误数 / 可观察次数、加权后验均值、错误率超过一半的后验概率。只列补充后有新增明确正误的项目。空白概率用横线表示。",
        "",
        "| 学生 | 核查项目 | 正式阶段 | 加入补充后 | 后判 |",
        "|---|---|---|---|---|",
    ]

    def describe(e):
        if not e or not e["summary"]["weighted"]:
            return "0/0 · — · —"
        s = e["summary"]
        w = s["weighted"]
        return f"{s['errors']}/{s['opportunities']} · {pct(w['mean'])} · {pct(w['probability_above_half'])}"

    for c in result["changes"]:
        if not c["counts"]["supplement"]["opportunities"]:
            continue
        key = (c["student_id"], c["skill"])
        lines.append(
            f"| {key[0]} | {label(key[1])} | {describe(before.get(key))} | {describe(after.get(key))} | {c['after']} |"
        )
    return lines + [""]


def _validation(view):
    lines = [
        "## 按时间回测",
        "",
        "只用目标测验之前的记录。目标测验内不更新历史，按同一学生和同一操作预测每条可观测结果，包含此前全对的操作。Brier 分数为预测概率与实际正误之间的均方误差，越低越好。各方案比较同一组样本。",
        "",
        "| 目标 | 有历史/可观察 | 学生 | 错误 | 个人历史频率 | 统一先验等权 | 统一先验加权 | 仅其他人参考率 | 参考率先验等权 | 参考率先验加权 |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for row in view["backtest"]:
        metrics = " | ".join(
            score(row[k])
            for k in ("raw", "equal", "weighted", "peer_only", "peer_equal", "peer_weighted")
        )
        lines.append(
            f"| {row['node_id']} | {row['eligible']}/{row['observed']} | {row['students']} | {row['errors']} | {metrics} |"
        )
    lines += [
        "",
        "参考率只取同批其他学生在此前节点的同类操作。探索性对照固定先验总量为 2，采用平滑后的参考率作为先验均值。此方案在查看公开批初步结果后加入，未用于更改诊断或正式风险估计。",
        "",
    ]
    for row in view["backtest"]:
        if not row["eligible"]:
            lines.append(f"- {row['node_id']} 缺少同操作的可比历史，未计算误差。")
            continue
        text = f"- {row['node_id']} 有 {row['peer_covered']} 条预测可用其他学生的历史参考率。"
        if row["repeat_history"]:
            text += (
                f"全部可评估操作中有 {row['repeat_history']} 条在预测前已有同题重做。"
                f"仅看这部分，统一先验下的等权分数为 {score(row['repeat_equal'])}，加权分数为 {score(row['repeat_weighted'])}。"
            )
        else:
            text += "预测前没有同题重做证据，无法检验权重的影响。"
        lines.append(text)
    lines += [
        "",
        "回测标签来自本系统识别的操作。题型、覆盖和补充练习安排都会影响结果。此结果不能证明真实教学收益、错因识别准确率或某个权重已最优。应在独立批次复核。",
        "",
    ]
    return lines


def _findings(result):
    """Select illustrative cases by evidence, independently of batch and IDs."""
    f, c = (result["risk"][k] for k in ("formal", "combined"))
    opening = ["## 主要发现", ""]
    focus = [e for e in f["estimates"] if e["sensitivity"]["status"] == "tested"]
    changed = [e for e in focus if e["sensitivity"]["agreement"] < 1]
    if changed:
        few = sum(e["summary"]["opportunities"] <= 3 for e in changed)
        opening.append(
            f"- 正式测验有 {len(changed)} 项判断随阈值改变，其中 {few} 项仅观察到两三次。建议先核查这些项目的作答过程，必要时用新题补测。"
        )
    before, after = index(f), index(c)
    gains = []
    for key in before.keys() & after.keys():
        first, last = (table[key]["summary"] for table in (before, after))
        if (
            first["opportunities"] == first["errors"] == 1
            and last["opportunities"] == last["errors"] == last["distinct_items"]
            and last["opportunities"] > 1
        ):
            gains.append((last["opportunities"], key))
    if gains:
        n, key = max(gains)
        a, b = (table[key]["summary"]["weighted"] for table in (before, after))
        opening.append(
            f"- {key[0]} 在“{label(key[1])}”上，正式测验 1 次错 1 次，补充后共 {n} 道不同题均出错。"
            f"观察错误率一直为 100%，但估计错误率的 90% 可信区间从 {pct(a['interval90'][0])}–{pct(a['interval90'][1])} 缩小到 {pct(b['interval90'][0])}–{pct(b['interval90'][1])}。"
        )
    scores = [b for b in c["backtest"] if b["eligible"]]
    if scores and all(b["equal"] > b["raw"] for b in scores):
        opening.append("- 用统一先验估计错误率时，各轮回测误差均高于个人历史错误率，暂不据此改判。")
    if scores and all(b["peer_equal"] < min(b["raw"], b["equal"], b["peer_only"]) for b in scores):
        opening.append(
            "- 将其他学生在同类操作上的历史表现与个人数据结合，各轮回测误差均有所降低。该对照仍需独立验证。"
        )
    if not any(e["kind"] == "same_node" for i in c["estimates"] for e in i["evidence"]):
        opening.append("- 该批次没有同次测验重做的可用操作，权重 0.25 仅在合成用例中验证。")
    return opening + [""]


def report(result):
    risk = result["risk"]
    lines = [
        f"# 第二阶段评估 · {risk['formal']['dataset_id']}",
        "",
        "仅供队内核查。原五类判断、作答得分和正式八列保持原口径。新增指标用于决定哪些结论值得优先复核。",
        "",
        "[操作风险对照](操作风险对照.csv) · [阈值敏感性](阈值敏感性.csv) · [重做权重对照](重做权重对照.csv) · [计算口径](../../../schemas/finals/diagnosis.md)",
        "",
        *_findings(result),
        "## 如何读数",
        "",
        "- 统计对象是下一次同类可观察操作的错误风险。报告中核查项目沿用可能的错因名称，不能仅凭名称认定学生有问题。",
        "- 在 Beta(1,1) 假设下，加权均值等于（1 + 加权错误量）除以（2 + 加权观察量）。首次权重 1、跨测验重做 0.5、同测验重做 0.25。非整数权重属于近似处理。CSV 的概率取 0 至 1，区间为等尾 90% 可信区间。",
        "- P(p > 0.5) 表示在该假设下，真实错误率超过一半的后验概率。它和分类一致率均不能解释为诊断准确率。",
        "- 最低观察次数取 2、3、4，持续错误比例严格超过 50%、60%、70%，最近连续出错取 1、2 次。共 18 组。默认分别为 3、50%、1。一个项目可能对多种设置敏感。",
        "",
        "## 诊断复核",
        "",
    ]
    for key, name in STAGES:
        lines.extend(_stage(risk[key], name))
    lines += _change_table(result) + _validation(risk["combined"])
    return "\n".join(lines).encode()


def risk_files(result):
    risk = result["risk"]
    return {
        "操作风险对照.csv": pair_table(result),
        "重做权重对照.csv": repeat_table(risk),
        "阈值敏感性.csv": sensitivity_table(risk),
        "第二阶段评估.md": report(result),
    }
