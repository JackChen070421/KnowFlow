"""Question-scoped curriculum links and evidence-sensitive teaching plans."""

import json
from collections import deque
from graphlib import TopologicalSorter

from jsonschema import Draft202012Validator

from knowflow.contracts import repo_root

from .skills import BOOKS, SKILLS


def load_curriculum():
    root = repo_root()
    data = json.loads((root / "knowledge/finals_curriculum.json").read_bytes())
    schema = json.loads((root / "schemas/finals/curriculum.schema.json").read_bytes())
    Draft202012Validator(schema).validate(data)
    graph = TopologicalSorter()
    seen = set()
    for edge in data["edges"]:
        a, b = edge["source"], edge["target"]
        if edge["id"] != f"{a}>{b}" or edge["id"] in seen:
            raise ValueError("duplicate or invalid prerequisite")
        seen.add(edge["id"])
        graph.add(b, a)
    graph.prepare()
    return data


CURRICULUM = load_curriculum()
EDGES = {e["id"]: e for e in CURRICULUM["edges"]}


def route(root, target, point):
    """A cited example must support each hop. Do not infer from graph reachability alone."""
    if root == target:
        return [root]
    question = point.split("P")[0]
    steps = CURRICULUM["steps"]
    if question + "P1" in steps and root not in steps.get(point, []):
        return []
    queue = deque([[root]])
    while queue:
        path = queue.popleft()
        for edge in EDGES.values():
            if edge["source"] != path[-1] or question not in edge["questions"]:
                continue
            extended = [*path, edge["target"]]
            if edge["target"] == target:
                return extended
            queue.append(extended)
    return []


def trace_path(a, obs):
    root, target = obs["root_indicator"], a["loss_indicator"]
    path = route(root, target, obs["point_id"])
    ids = [f"{x}>{y}" for x, y in zip(path, path[1:], strict=False)]
    relation = "本指标" if root == target else "步骤线索，前置关系待核查"
    if ids:
        relation = "教材对照，待教师复核 · " + "；".join(
            EDGES[k]["scope"] + " " + EDGES[k]["basis"] for k in ids
        )
    return dict(
        record_id=a["record_id"],
        material_id=a["material_id"],
        point_id=obs["point_id"],
        indicators=path or [root, target],
        edge_ids=ids,
        relation=relation,
    )


# PLAN also covers alternative solution paths. Only use exercises which actually
# elicit this operation in a standard solution, e.g. distinguish signs of divisors.
EXTRA_QUESTIONS = {
    "bracket": "Q010 Q016 Q018 Q055 Q056 Q058 Q059",
    "distribute": "Q006 Q025 Q055 Q057 Q062 Q065",
    "combine": "Q009 Q015 Q055 Q056 Q058 Q062",
    "transfer": "Q019 Q023 Q025 Q056 Q057 Q058 Q037 Q039 Q040 Q061 Q062",
    "quotient": "Q041 Q043 Q049 Q056 Q058 Q062 Q063 Q064 Q065",
    "flip": "Q041 Q049 Q064 Q065",
    "positive": "Q046 Q052 Q066",
    "join": "Q044 Q047 Q048 Q065",
    "endpoint": "Q044 Q045 Q046 Q065",
    "minus": "Q076",
    "eliminate": "Q029 Q035",
    "substitute": "Q032",
    "back": "Q030 Q059",
    "system": "Q033",
    "constraint": "Q051 Q054",
    "check_system": "Q028",
}

# Result-only items: a neighbouring task is for observation, never proof of a specific cause.
PEERS = {
    "Q002": "Q013 Q007",
    "Q007": "Q013 Q002",
    "Q013": "Q002 Q007",
    "Q005": "Q010 Q009",
    "Q010": "Q016 Q009",
    "Q016": "Q010 Q015",
    "Q019": "Q023 Q022",
    "Q020": "Q024 Q022",
    "Q021": "Q022 Q055",
    "Q023": "Q019 Q022",
    "Q024": "Q020 Q025",
    "Q026": "Q022 Q025",
    # Single-equation and back-substitution probes use a focused authored item.
    "Q029": "Q035 Q028",
    "Q032": "Q031 Q059",
    "Q035": "Q029 Q028",
    "Q037": "Q039 Q040",
    "Q038": "Q040 Q046",
    "Q039": "Q037 Q040",
    "Q044": "Q045 Q047",
    "Q053": "Q046 Q049",
    "Q067": "Q068 Q071",
    "Q068": "Q067 Q071",
}


def load_probes():
    root = repo_root()
    bank = json.loads((root / "knowledge/finals_probes.json").read_bytes())
    schema = json.loads((root / "schemas/finals/probes.schema.json").read_bytes())
    Draft202012Validator(schema).validate(bank)
    if any(not k.startswith("review.") and SKILLS[k].root != v["root"] for k, v in bank.items()):
        raise ValueError("probe indicator mismatch")
    return bank


PROBES = load_probes()


# Prompts ask for a decision and a check. They never disclose a numerical solution.
HINTS = {
    "unit": ("在每个数量旁写出单位。", "检查结果所表示的量与题目所问的量是否一致。"),
    "like": ("暂时遮住系数，按字母种类分组。", "比较每个字母的指数，再检查字母顺序是否影响乘积。"),
    "numberline": ("先核对边界是否包含在解集内。", "取一个符合条件的数，检查它是否在所画射线上。"),
    "copy": ("在原式中分开标记每一项的符号。", "把最后两行对齐，逐项检查是否抄漏或改号。"),
    "power": ("圈出指数实际作用的底数。", "将乘方展开成相同因数的乘积，核对括号外的符号。"),
    "bracket": (
        "圈出括号前的符号，给每一项画一条连线。",
        "逐项写出乘积，再用原式检查第二项的符号。",
    ),
    "distribute": ("标出括号外的因数和括号内各项。", "把各项的乘积单独写一行，核对有无遗漏。"),
    "combine": ("按字母和指数给各项分组。", "单列带符号的系数运算，再把字母部分写回去。"),
    "transfer": (
        "标出准备移动的项，保留原来的符号。",
        "在两边写出相同的加减操作，再和移项结果比较。",
    ),
    "denominator": ("找出分母的公倍数，圈出整数项。", "逐项核查两边所乘的数，检查有没有漏乘。"),
    "quotient": (
        "把被除数和除数的符号分开标记。",
        "先判断商的符号，再用乘法验算。遇到不等式时另查方向。",
    ),
    "flip": ("标记两边乘或除的数，先判断正负。", "用一对大小已知的数做同样变换，核对方向与边界。"),
    "positive": ("标出两边同除的数，确认符号。", "取一个符合原式的数，检查它是否仍在解集中。"),
    "join": (
        "先分别写出两个条件并标在同一数轴上。",
        "在重叠范围内外各取一个数，分别代回两个条件。",
    ),
    "endpoint": ("逐个圈出边界，标出是否允许取等。", "把端点代回每个条件，决定用空心还是实心点。"),
    "minus": ("标出减号和负号各自的作用。", "改写成加法，再在数轴上核对移动方向。"),
    "addition": ("保留每项的符号，先比较绝对值。", "分开核对符号和数值，再用逆运算检查。"),
    "eliminate": (
        "对齐未知数，比较同一列的系数。",
        "标出每个方程所乘的倍数，核对常数项也参与运算。",
    ),
    "substitute": ("找出可用另一个未知数替换的式子。", "把替换的整体加括号，逐项检查系数。"),
    "back": ("选一个原方程，把已求出的数加括号代入。", "求出另一未知数后，代入两个原方程检查。"),
}

ROOT_HINTS = {
    "T00I1": ("圈出每个数的符号，标出减法。", "把减法改写成加法，在数轴上检查方向。"),
    "T00I2": ("分清底数、因数和括号的范围。", "标出先后次序，每一步单独判断符号和数值。"),
    "T01I1": ("给每个量标出含义和单位。", "用具体数代入列式，逐项核对原题的数量关系。"),
    "T01I2": ("用线标出每一项及其符号。", "对照展开前后各项，代入同一个数检查两式。"),
    "T01I3": (
        "先写出化简后的式子，圈出不随取值变化的部分。",
        "用式子的结构解释结论，再用特例核查。",
    ),
    "T02I1": ("写出两边分别做了什么运算。", "把所求值代回原方程，分别计算左右两边。"),
    "T02I2": ("标出准备消去的未知数和依据。", "在两个原方程中分别代入，写出核对过程。"),
    "T02I3": ("整理各量的单位，逐条标出等量关系。", "把解代回题意，检查所求对象和实际限制。"),
    "T03I1": ("标出每次变形的运算和运算数的符号。", "代入边界和边界两侧的数，核对方向。"),
    "T03I2": ("分别标记每个条件的取值范围。", "选取端点和区间内的数，检查是否同时满足。"),
    "T03I3": ("圈出限制词，区分上限、下限和取等条件。", "用临界值及相邻整数核对实际意义。"),
}


def teaching_plan(skill, spec, category, catalog, seen, paths, hints):
    review = skill.startswith("review.")
    optional = category in {"偶发", "已改正", "未发现问题"}
    # Preserve one line of work. Prefer a concrete prerequisite loss over a later standalone item.
    target = next((p for p in reversed(paths) if p["edge_ids"]), paths[-1] if paths else None)
    origin = target["material_id"] if target else hints[-1]["material_id"] if hints else ""
    chain = target["indicators"] if target and target["edge_ids"] else [spec.root]
    if review:
        pool = [*PEERS.get(origin, "").split(), origin]
    else:
        pool = [*spec.probes.split(), *EXTRA_QUESTIONS.get(skill, "").split()]
    pool = [q for q in dict.fromkeys(pool) if q in catalog and catalog[q]["kind"] == "question"]
    # Do not treat a whole indicator as interchangeable with the requested operation.
    pool.sort(key=lambda q: (q in seen, spec.root not in catalog[q]["indicator_ids"]))
    fresh = [q for q in pool if q not in seen]
    questions = (fresh or pool)[: 1 if optional or not fresh else 2]
    if optional and origin:
        questions = [origin]
    reused = [q for q in questions if q in seen]
    materials = questions.copy()
    if category == "持续存在" and (book := BOOKS.get(spec.root[:3])) in catalog:
        materials.insert(0, book)
    probe = None
    focused = any(spec.root in catalog[q]["indicator_ids"] for q in fresh)
    if not optional and not focused and skill in PROBES and PROBES[skill]["root"] == spec.root:
        # Solution and marking guidance stay in the teacher-only catalogue.
        entry = PROBES[skill]
        probe = dict(
            id="KF-" + skill, prompt=entry["prompt"], source="团队自编", basis=entry["basis"]
        )
    reason = (
        "先补写过程，核对相近任务中的做法，尚不能从失分确定错因。"
        if review
        else "逐行写出对应操作，单独核查这一步。"
    )
    if len(chain) > 1:
        reason = " ".join(EDGES[k]["reason"] for k in target["edge_ids"])
    if probe:
        reason += (
            "先用自编题单独观察，再回看原题。" if reused else "先用自编题单独观察，再换题核对。"
        )
    if optional:
        reason = "只在下次遇到时自查，不安排专项练习。"
    dest = "回到 " + origin + "，独立重做并说明依据。" if origin else "在下一道同类题中说明依据。"
    success = "独立完成并解释关键步骤后，" + dest
    if probe:
        success = "独立完成自编新题并解释关键步骤后，" + dest
    elif reused or not questions:
        success = "原题只供复盘。请教师另选同类新题，独立做对并说明后，" + dest
    if not probe and category == "待核实" and len(fresh) > 1:
        success = "两次均能独立完成并解释关键步骤后，" + dest
    retry = "标记第一次不一致的步骤，按提示复习对应内容，再换题核对。"
    if optional:
        success = "保持原进度，下次自然遇到时再观察。"
        retry = "记录新证据，交教师重新核查，不自动追加专项。"
    check = "结果不一致或过程缺失，先补写依据并请教师核对。提示后完成不算独立通过。"
    prompts = ROOT_HINTS.get(spec.root, ("写清已知量和目标。", "逐行写出依据，再核对原题。"))
    return materials, dict(
        probe=probe,
        reason=reason,
        hints=list(
            PROBES[skill]["hints"] if probe else prompts if review else HINTS.get(skill, prompts)
        ),
        return_to=origin,
        route=chain,
        reused=reused,
        branches=dict(independent=success, repeat_error=retry, uncertain=check),
    )
