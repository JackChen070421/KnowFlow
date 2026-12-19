"""One opportunity per observed operation per current scored submission."""

from collections import Counter, defaultdict
from itertools import combinations

from .catalog import RANK
from .skills import BOOKS, SKILLS, definition


def classify(nodes, *, minimum=3, error_percent=50, recent=1):
    """Ordered (node_id, is_error) observations, excluding indirect evidence."""
    if minimum < 2 or not 0 <= error_percent <= 100 or recent < 1:
        raise ValueError("invalid classification parameters")
    if not nodes:
        return "无法判断"
    errors = sum(bad for _, bad in nodes)
    if not errors:
        return "未发现问题"
    last = nodes[-1][0]
    latest = [bad for n, bad in nodes if n == last]
    prior = Counter(n for n, bad in nodes if n != last and bad)
    if max(prior.values(), default=0) >= 2 and len(latest) >= 2 and not any(latest):
        return "已改正"
    if len(nodes) >= minimum:
        if (
            100 * errors > error_percent * len(nodes)
            and len(nodes) >= recent
            and all(bad for _, bad in nodes[-recent:])
        ):
            return "持续存在"
        if errors == 1:
            return "偶发"
    return "待核实"


def metric(rows):
    score = sum(r["score"] for r in rows)
    possible = sum(r["possible"] for r in rows)
    return dict(
        records=len(rows),
        students=len({r["student_id"] for r in rows}),
        score=score,
        possible=possible,
        rate=round(score / possible, 6) if possible else None,
        record_ids=[r["record_id"] for r in rows],
    )


def summary(rows, indicators, nodes):
    themes = sorted({k[:3] for k in indicators})
    return dict(
        overall=metric(rows),
        by_node={
            node: {
                k: metric([a for a in rows if a["node_id"] == node and a["loss_indicator"] == k])
                for k in indicators
            }
            for node in nodes
        },
        nodes={n: metric([a for a in rows if a["node_id"] == n]) for n in nodes},
        themes={k: metric([a for a in rows if a["loss_indicator"][:3] == k]) for k in themes},
        indicators={k: metric([a for a in rows if a["loss_indicator"] == k]) for k in indicators},
    )


def observations(rows):
    """Deduplicate repeated mentions in one process, retaining the strongest observation."""
    buckets = defaultdict(list)
    for a in rows:
        by_skill = {}
        for o in a["observations"]:
            skill = o["skill"]
            if skill not in by_skill or RANK[o["verdict"]] > RANK[by_skill[skill]["verdict"]]:
                by_skill[skill] = o
        for skill, o in by_skill.items():
            buckets[skill].append((a, o))
    return buckets


def candidates(spec, materials, category):
    questions = [k for k in spec.probes.split() if k in materials]
    other = [
        k
        for k, v in materials.items()
        if v["kind"] == "question" and spec.root in v["indicator_ids"] and k not in questions
    ]
    chosen = (questions or other)[:2]
    if category in ("偶发", "已改正"):
        chosen = chosen[:1]
    if category == "持续存在" and (book := BOOKS.get(spec.root[:3])) in materials:
        chosen.insert(0, book)
    return chosen


ACTIONS = {
    "持续存在": "先练根因对应的操作，再回原题型复核同一步骤",
    "已改正": "撤下专项训练，后续变式中观察是否保持",
    "偶发": "核对一次出错步骤，暂不追加专项练习",
    "待核实": "补测并写出过程，重复同错则先补基础，连续正确则回原题，结果不一继续核验",
    "无法判断": "补做能观察该步骤的题，能解释则回原题，出错则核对同类记录",
    "未发现问题": "保留后续观察，暂不安排专项练习",
}


def crosscheck(skill, rows):
    """Independent checks separate hypotheses even when the lost point is identical."""
    others = {
        "flip": "quotient",
        "quotient": "flip",
        "bracket": "transfer",
        "transfer": "bracket",
        "join": "flip",
        "distribute": "combine",
        "product": "minus",
    }
    peer = others.get(skill)
    if not peer:
        return [], ""
    checks = [
        (a["record_id"], o["verdict"])
        for a, o in observations(rows).get(peer, [])
        if o["verdict"] in ("correct", "error")
    ]
    if not checks:
        return [], "缺少对照步骤，另一解释仍需核实。"
    label = {
        "quotient": "负数除法",
        "flip": "负数反向",
        "transfer": "移项",
        "bracket": "负号展开",
        "combine": "合并同类项",
        "minus": "减负数",
    }[peer]
    n = sum(v == "error" for _, v in checks)
    detail = f"对照{label}共{len(checks)}次，错{n}次。"
    if n:
        detail += "两类操作分别检查，不由一个零分推断两处错误。"
    else:
        detail += "现有对照未见此类错误。"
    return [k for k, _ in checks], detail


def trace_path(a, obs, materials):
    """Expose the concrete operation and any extra inferred link for task 1 review."""
    root, target = obs["root_indicator"], a["loss_indicator"]
    mat = materials[a["material_id"]]
    via = mat["involved_indicator_ids"]
    if root == target:
        relation = "本指标"
        path = [target]
    elif root in via:
        relation = "题级关联及实际步骤"
        path = [root, target]
    elif root == "T00I2" and target == "T03I2" and "T03I1" in via:
        relation = "经单个不等式求解追溯"
        path = [root, "T03I1", target]
    else:
        relation = "步骤推断，待对照学科关系表"
        path = [root, target]
    return dict(
        record_id=a["record_id"],
        material_id=a["material_id"],
        point_id=obs["point_id"],
        relation=relation,
        indicators=path,
    )


def issue(skill, entries, rows, materials, context=()):
    spec = definition(skill, entries[0][1]["root_indicator"] if entries else "", materials)
    seen = [(a, o) for a, o in entries if o["verdict"] in ("correct", "error")]
    hints = [a for a, o in entries if o["verdict"] in ("indirect", "unresolved")]
    wrong = [a for a, o in seen if o["verdict"] == "error"]
    status = classify([(a["node_id"], o["verdict"] == "error") for a, o in seen])
    if hints and not wrong:
        newest = max(a["node_id"] for a in hints)
        if sum(a["node_id"] > newest for a, _ in seen) < 2:
            status = "待核实" if seen else "无法判断"
    by_node = {}
    for a, o in seen:
        count = by_node.setdefault(a["node_id"], dict(opportunities=0, errors=0))
        count["opportunities"] += 1
        count["errors"] += int(o["verdict"] == "error")
    ids, alt = crosscheck(skill, rows)
    label = spec.label
    text = f"{label}。可观察{len(seen)}次，错{len(wrong)}次。"
    if wrong and all(not o["line"] for _, o in seen if o["verdict"] == "error"):
        text += "仅核对单项作答结果，未推断中间过程。"
    if not wrong:
        text = "待查项目为" + text
    if hints:
        text += f"另有{len(hints)}次仅能定位失分或疑点，不计为已证实步骤错误。"
    repeat_ids = [a["record_id"] for a, _ in seen if a.get("repeat_of")]
    distinct = len({a["material_id"] for a, _ in seen})
    repeated = len(repeat_ids)
    if repeated:
        text += f"涉及{distinct}道不同题，其中{repeated}次为同题重做。"
        if status == "已改正" and all(
            a.get("repeat_of") for a, _ in seen if a["node_id"] == seen[-1][0]["node_id"]
        ):
            text += "最近节点仅在原题上改正，尚需新题验证。"
    if ids:
        text += f"对照操作涉及{len(ids)}条记录，可与上述记录重合。"
    if context:
        text += f"{len(context)}条背景记录未提供可独立判断的该步骤。"
    if carried := sum(len(a["carried"]) for a in wrong if len(a["direct"]) == 1):
        text += f"另有{carried}个后续评分点连带失分。"
    loss = sorted({a["loss_indicator"] for a in wrong + hints if a["score"] < a["possible"]})
    evidence = list(dict.fromkeys([a["record_id"] for a, _ in entries] + list(context)))
    return dict(
        skill=skill,
        root_indicator=spec.root,
        loss_indicators=loss,
        label=label,
        category=status,
        opportunities=len(seen),
        errors=len(wrong),
        by_node=by_node,
        error_ids=[a["record_id"] for a in wrong],
        correct_ids=[a["record_id"] for a, o in seen if o["verdict"] == "correct"],
        hint_ids=[a["record_id"] for a in hints],
        context_ids=list(context),
        distinct_items=distinct,
        repeat_ids=repeat_ids,
        paths=[trace_path(a, o, materials) for a, o in seen if o["verdict"] == "error"],
        evidence_ids=evidence,
        support_ids=ids,
        explanation=text,
        alternative=(spec.alternative or "核对同类题的解答过程，排查上一步连带失分") + "。" + alt,
        materials=candidates(spec, materials, status),
        action=ACTIONS[status],
    )


def diagnose(rows, materials, indicators):
    groups = observations(rows)
    result = {}
    for skill, entries in groups.items():
        if not any(o["verdict"] != "correct" for _, o in entries):
            continue
        result[skill] = issue(skill, entries, rows, materials)
    # Only flag a defined diagnostic gap within a measured theme. Never
    # invent a zero mark or infer a gap from the future supplement roster.
    for skill in ("flip", "join", "bracket"):
        spec = SKILLS[skill]
        if skill in groups or spec.root not in indicators:
            continue
        context = [a["record_id"] for a in rows if a["loss_indicator"][:3] == spec.root[:3]]
        if not context and spec.root.startswith("T03") and any(a["node_id"] == "N02" for a in rows):
            # A tested domain with no T03 tasks is an observation gap, not a success.
            context = [a["record_id"] for a in rows if a["node_id"] == "N02"]
        if context:
            result[skill] = issue(skill, [], rows, materials, context)
    return [result[k] for k in sorted(result)]


def causes(rows):
    out = []
    for skill, entries in sorted(observations(rows).items()):
        valid = [(a, o) for a, o in entries if o["verdict"] in ("error", "correct")]
        if not valid:
            continue
        errors = [a for a, o in valid if o["verdict"] == "error"]
        out.append(
            dict(
                skill=skill,
                root_indicator=SKILLS[skill].root,
                label=SKILLS[skill].label,
                opportunities=len(valid),
                errors=len(errors),
                students=len({a["student_id"] for a, _ in valid}),
                affected=len({a["student_id"] for a in errors}),
                rate=round(len(errors) / len(valid), 6),
                error_ids=[a["record_id"] for a in errors],
                evidence_ids=[a["record_id"] for a, _ in valid],
            )
        )
    return sorted(out, key=lambda c: (-c["affected"], -c["errors"], c["skill"]))


def profiles(data, attempts, audit, nodes, materials):
    indicators = sorted(i["indicator_id"] for i in data["indicators"])
    students = []
    classes = []
    members = defaultdict(list)
    for s in sorted(data["students"], key=lambda v: v["student_id"]):
        sid = s["student_id"]
        members[s["class_id"]].append(sid)
        rows = [a for a in attempts if a["student_id"] == sid]
        raw = [a for a in audit if a["student_id"] == sid]
        quality = dict(
            decisions=dict(Counter(a["decision"] for a in raw)),
            pending=sum(a["status"] == "pending" and a["decision"] == "unscored" for a in raw),
            not_attempted=sum(
                a["status"] == "not_attempted" and a["decision"] == "unscored" for a in raw
            ),
            excluded_ids=[a["record_id"] for a in raw if a["decision"] != "included"],
            review_ids=[a["record_id"] for a in rows if a["review"]],
        )
        students.append(
            dict(
                student_id=sid,
                class_id=s["class_id"],
                quality=quality,
                issues=diagnose(rows, materials, indicators),
                **summary(rows, indicators, nodes),
            )
        )
    for cid, sids in sorted(members.items()):
        rows = [a for a in attempts if a["student_id"] in sids]
        categories = Counter(
            i["category"] for s in students if s["class_id"] == cid for i in s["issues"]
        )
        classes.append(
            dict(
                class_id=cid,
                size=len(sids),
                categories=dict(categories),
                causes=causes(rows),
                **summary(rows, indicators, nodes),
            )
        )
    return students, classes


def gap(left, right):
    return round(abs(left["rate"] - right["rate"]), 6)


def comparisons(attempts, students, nodes):
    """Compare observed groups within one node and theme; include actual denominators."""
    classes = {s["student_id"]: s["class_id"] for s in students}
    pairs = []
    groups = []
    for node in nodes:
        if node == "N03":
            continue
        for theme in sorted({a["loss_indicator"][:3] for a in attempts}):
            rows = [
                a for a in attempts if a["node_id"] == node and a["loss_indicator"][:3] == theme
            ]
            by_class = defaultdict(list)
            by_student = defaultdict(list)
            for a in rows:
                by_class[classes[a["student_id"]]].append(a)
                by_student[a["student_id"]].append(a)
            for left, right in combinations(sorted(by_class), 2):
                sides = []
                for cid in [left, right]:
                    group = by_class[cid]
                    items = defaultdict(list)
                    for a in group:
                        items[a["material_id"]].append(a)
                    risks = causes(group)
                    sides.append(
                        dict(
                            class_id=cid,
                            **metric(group),
                            causes=risks,
                            teaching_focus=[c["skill"] for c in risks if c["affected"]][:3],
                            items={
                                key: dict(**metric(g), causes=causes(g))
                                for key, g in sorted(items.items())
                            },
                        )
                    )
                groups.append(dict(node_id=node, theme_id=theme, rate_gap=gap(*sides), sides=sides))
            results = {}
            for sid, g in by_student.items():
                failures = [c for c in causes(g) if c["errors"]]
                if failures:
                    results[sid] = dict(student_id=sid, **metric(g), causes=failures)
            for a, b in combinations(sorted(results), 2):
                x, y = results[a], results[b]
                delta = gap(x, y)
                if delta > 0.05 or x["causes"][0]["skill"] == y["causes"][0]["skill"]:
                    continue

                def items(sid, by_student=by_student):
                    return {z["material_id"]: z["score"] for z in by_student[sid]}

                same = items(a) == items(b)

                def prior(sid, by_student=by_student):
                    return any(
                        e["root_indicator"] != z["loss_indicator"]
                        for z in by_student[sid]
                        for e in z["observations"]
                        if e["verdict"] == "error"
                    )

                pairs.append(
                    dict(
                        node_id=node,
                        theme_id=theme,
                        sides=[x, y],
                        rate_gap=delta,
                        same_items_and_scores=same,
                        has_prerequisite=prior(a) or prior(b),
                    )
                )
    pairs.sort(
        key=lambda x: (
            not x["same_items_and_scores"],
            not x["has_prerequisite"],
            x["rate_gap"],
            -x["sides"][0]["records"],
        )
    )
    return sorted(groups, key=lambda x: x["rate_gap"]), pairs
