"""Local, replayable review appendix. Keep the original submission and scores untouched."""

import json
from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory

from .audit import encode
from .crosscheck import describe
from .pipeline import encoded
from .skills import SKILLS
from .step_review import SKILL_NAMES, replay

NAMES = {
    "candidate": "待教师确认",
    "low": "低把握，人工排查",
    "conflict": "先核对评分",
    "no_process": "需补过程",
    "unsupported": "未覆盖的形式",
    "ambiguous": "多解或依据不充分",
    "offline": "仅规则",
    "invalid": "校验拦截",
    "abstain": "模型保留判断",
    "unavailable": "调用失败",
}
LEVEL = {None: "", "high": "高", "medium": "中", "low": "低"}
STAGES = {"formal": "正式", "supplement": "仅补充"}
TRACE = ["批次", "节点", "记录", "评分点", "原表逻辑行", "过程范围"]


def _span(q):
    if not q["lines"]:
        return ""
    lo, hi = q["lines"]
    return f"过程第{lo}至{hi}行"


def trace(review, q):
    return [
        review["dataset_id"],
        q["node_id"],
        q["record_id"],
        q["point_id"],
        q["source_row"],
        _span(q),
    ]


def sheet(review):
    rows = [
        [
            *TRACE,
            "学生",
            "题目",
            "原有直接失分点",
            "前序已识别错误",
            "原有疑点",
            "复核分流",
            "人工待查方向",
            "模型把握",
            "本机数学复算",
            "核查理由",
            "核查动作",
            "历史同操作观察次数",
            "加权错误风险",
            "90%区间下界",
            "90%区间上界",
        ]
    ]
    for q in review["rows"]:
        label = review["decisions"].get(q["pattern"], {}).get("skill")
        rows.append(
            [
                *trace(review, q),
                q["student_id"],
                q["material_id"],
                "、".join(q["direct"]),
                "、".join(SKILLS[k].label for k in q["prior_skills"]),
                "、".join(SKILLS[k].label for k in q["hints"]),
                NAMES[q["route"]],
                SKILL_NAMES.get(label, ""),
                LEVEL[q["confidence"]],
                describe(q["crosscheck"]),
                q["reason"],
                q["action"],
                q["history_n"] if q["skill"] else None,
                q["risk_mean"],
                q["risk_low"],
                q["risk_high"],
            ]
        )
    return encode(rows)


def blind(review):
    # No model labels, classifier outputs, learner IDs or raw text.
    return encode(
        [[*TRACE[:-1], "教师判断", "依据行号或备注"]]
        + [[*trace(review, q)[:-1], "", ""] for q in review["rows"]]
    )


def report(review, result):
    rows = review["rows"]
    counts = Counter(r["route"] for r in rows)
    decisions = review["decisions"]
    sizes = Counter(r["pattern"] for r in rows if r["pattern"])
    lines = [
        "# 任务 2 第三阶段 · 数学步骤辅助复核",
        "",
        f"批次 {review['dataset_id']}，模型 {review['provider']} / {review['model']}。仅限队内复核。",
        "",
        f"共 {len(rows)} 个原待核查评分点，其中 {sum(sizes.values())} 个可提取抽象模式。"
        f"去重后共 {len(sizes)} 种模式，实际发起 {len(decisions)} 次模式请求。"
        f"得到 {counts['candidate']} 个中高把握候选，{counts['low']} 个低把握提示。"
        "不同记录可能共用一次返回。全部仍需人工判断。",
        "",
        "[逐项复核](步骤复核.csv) · [独立审阅空表](教师独立复核模板.csv) · [离线复验数据](step_review.json)",
        "",
        f"[教学复核明细](评分点教学复核.csv)列出 {sum(bool(r['finding']) for r in rows)} 个可独立复算或核分的评分点。末步缺少独立证据时仍列待查。",
        "",
        "## 与第二阶段对照",
        "",
        "正式包括 N01、N02。合并含 N03，不能将两行相加。前后两列按同一批次、同一口径计算。",
        "",
        "|范围|作答|直接失分点|连带失分点|原待核查|当前待核查|中高把握方向|低把握提示|",
        "|---|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for stage, title in (("formal", "正式"), ("combined", "合并")):
        attempts = result[stage]["attempts"]
        group = [q for q in rows if stage == "combined" or q["stage"] == "formal"]
        direct, carried, before = [
            sum(len(r[k]) for r in attempts) for k in ("direct", "carried", "review")
        ]
        if before != len(group):
            raise ValueError("incomplete review population")
        tags = Counter(r["route"] for r in group)
        lines.append(
            f"|{title}|{len(attempts)}|{direct}|{carried}|{before}|{len(group)}|{tags['candidate']}|{tags['low']}|"
        )
    lines += [
        "",
        "复核模块只读正式输出。原始得分、五类判断、操作计数、贝叶斯估计和正式八列表均不更新。"
        "候选数量只衡量复核分流，不能用来估算准确率或教学增益。",
        "",
        "## 复核去向",
        "",
        "|去向|正式|仅补充|合计|",
        "|---|---:|---:|---:|",
    ]
    for route, title in NAMES.items():
        if counts[route]:
            formal = sum(r["stage"] == "formal" and r["route"] == route for r in rows)
            lines.append(f"|{title}|{formal}|{counts[route] - formal}|{counts[route]}|")
    lines += [
        "",
        "## 有过程的待查项目",
        "",
        "|题目及评分点|前序已识别错误|人工待查方向|状态|数量|",
        "|---|---|---|---|---:|",
    ]
    examples = Counter()
    for r in rows:
        if not r["pattern"]:
            continue
        d = decisions.get(r["pattern"], {})
        earlier = "、".join(SKILLS[k].label for k in r["prior_skills"]) or "无"
        label = SKILL_NAMES.get(d.get("skill"), "保留判断")
        examples[r["point_id"], earlier, label, NAMES[r["route"]]] += 1
    for (point, earlier, label, state), n in sorted(examples.items()):
        lines.append(f"|{point}|{earlier}|{label}|{state}|{n}|")
    if not examples:
        lines.append("|—|—|—|无适用模式|0|")
    checks = Counter((r["point_id"], describe(r["crosscheck"])) for r in rows if r["crosscheck"])
    if checks:
        lines += ["", "## 本机数学复算", "", "|评分点|复算依据|数量|", "|---|---|---:|"]
        for (point, proof), n in sorted(checks.items()):
            lines.append(f"|{point}|{proof}|{n}|")
        lines += [
            "",
            "自列式指学生自己写出的方程。代回全部成立，只说明计算与所列方程一致，仍须核对方程是否符合题意。"
            "代回不成立也可能来自前一步失误，不能据此认定学生没有检验能力。复算没有新增扣分。",
        ]
    lines += [
        "",
        "## 教师如何复核",
        "",
        "1. 把独立复核模板另存一份。先按节点、原表逻辑行和记录编号查原题、评分要求及解题过程。N03 对应补充表。"
        "模板不显示模型意见。多人可分别标记“连带、独立、无误、无法判定”，记下证据行号。",
        "2. 再打开步骤复核表。相邻变形标明两行，解释或检验的缺项检查标明全文范围。"
        "未检出关键词可能来自其他写法，不能仅凭关键词认定学生漏写。"
        "前面已有错误时，先给出正确中间结果，请学生单独完成末步，再辨别是否需要单独训练。",
        "3. 中高把握候选只关联该学生此前节点同一操作的明确证据。风险空白表示无历史或不适用。"
        "模型自评把握、贝叶斯错误风险、教师认可率含义不同。低把握提示只供排查，"
        "格式、引用或数学核验不通过的内容直接丢弃。所有项目均须人工确认。",
        "",
        "## 数据边界",
        "",
        "模型只收到预设的抽象数学模式摘要，未收到原题、原文、学号、题号、分数、答案、行号、学生行或原始人数。"
        "同一模式只请求一次。复验使用受限标签重建本机证据位置，不重发请求。"
        "独立评测批需单独运行。模型重新生成的措辞或选择可能不同。",
    ]
    return "\n".join(lines) + "\n"


def teaching_sheet(review):
    rows = [
        [
            *TRACE,
            "前序直接失分",
            "教学处置",
            "计算核对",
            "复核判断",
            "下一步",
            "教材依据",
            "原分处理",
        ]
    ]
    labels = {
        "score_conflict": "核对原评分",
        "prior_dependency": "前错影响，末步待独立观察",
        "model_mismatch": "先核对建模，末步待独立观察",
        "calculation_mismatch": "先纠正求解，末步待独立观察",
    }
    for q in review["rows"]:
        f = q["finding"]
        if not f:
            continue
        rows.append(
            [
                *trace(review, q),
                "、".join(q["direct"]),
                labels[f["status"]],
                describe(q["crosscheck"]) or "按题意独立代回",
                f["reason"],
                f["action"],
                f["basis"],
                "保留原分，不新增错误",
            ]
        )
    return encode(rows)


def payload(review, result):
    return {
        "step_review.json": encoded(review),
        "步骤复核.csv": sheet(review),
        "评分点教学复核.csv": teaching_sheet(review),
        "教师独立复核模板.csv": blind(review),
        "第三阶段评估.md": report(review, result).encode(),
    }


def save(out, review, result):
    out.mkdir(parents=True, exist_ok=True)
    content = payload(review, result)
    with TemporaryDirectory(dir=out) as folder:
        for name, value in content.items():
            (Path(folder) / name).write_bytes(value)
        for name in content:
            (Path(folder) / name).replace(out / name)


def verify_review(out, data, result):
    saved = json.loads((out / "step_review.json").read_bytes())
    replay(data, result, saved)
    for name, value in payload(saved, result).items():
        if (out / name).read_bytes() != value:
            raise ValueError("step review differs from replay")
    return saved
