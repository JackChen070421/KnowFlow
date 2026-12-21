"""Student map projections. Share formal percentages only for the viewer and the five displayed leaders."""

from collections import Counter, defaultdict
from statistics import mean

from knowflow.diagnosis.finals.pipeline import transitions
from knowflow.diagnosis.finals.profiles import diagnose, observations
from knowflow.diagnosis.finals.step_review import review_notes
from knowflow.io.finals import records
from knowflow.web.evaluation import add_frequency, assess_rows, is_evaluation


def _signals(rows, issues):
    """Only direct step observations can change a planet. One vote per operation per event."""
    categories = {i["skill"]: i["category"] for i in issues}
    result = {}
    for skill, entries in observations(rows).items():
        seen = [(a, o) for a, o in entries if o["verdict"] in ("correct", "error")]
        if not seen:
            continue
        result[skill] = dict(
            root=seen[0][1]["root_indicator"],
            category=categories.get(skill, "未发现问题"),
            ids=[a["record_id"] for a, _ in seen],
            paths=[
                dict(record=a["record_id"], question=a["material_id"], target=a["loss_indicator"])
                for a, o in seen
                if o["verdict"] == "error"
            ],
        )
    return result


def star_diagnosis(data, sid, *, with_report=False):
    """Freeze the formal result before separately evaluating additional evidence."""
    evaluation = is_evaluation(data)
    extra_stage = "practice" if evaluation else "supplement"
    catalog = {m["material_id"]: m for m in data["materials"]}
    indicators = {i["indicator_id"] for i in data["indicators"]}

    def assess_stage(stage):
        own = records(data, stage=stage, view="included", student_id=sid)
        return assess_rows(data, own, catalog)

    def exposure(stage):
        rows = records(data, stage=stage, view="audit", student_id=sid)
        return [r for r in rows if not r.get("absent")]

    formal = assess_stage("formal")
    issues = diagnose(formal, catalog, indicators, exposure("formal"))
    first = [a for a in formal if a["node_id"] == "N01"]
    history = {
        "first": _signals(first, diagnose(first, catalog, indicators)),
        "formal": _signals(formal, issues),
    }
    combined, current = formal, issues
    if records(data, stage=extra_stage, view="included", student_id=sid):
        combined = assess_stage("combined")
        current = diagnose(combined, catalog, indicators, exposure("combined"))
        history["combined"] = _signals(combined, current)
    fields = ("root_indicator", "category", "explanation", "action", "evidence_ids")
    result = dict(issues=[{k: i[k] for k in fields} for i in issues], history=history)
    if with_report:
        total = len(records(data, stage=extra_stage, view="latest", student_id=sid))
        report = _report(sid, formal, combined, issues, current, catalog, total)
        if evaluation:
            report["dataset_id"] = data["dataset_id"]
            for row in formal:
                report["trace"][row["record_id"]]["formal_repeat_of"] = row["repeat_of"]
            by_skill = {i["skill"]: i for i in current}
            for item in report["items"]:
                add_frequency(item, by_skill.get(item["skill"]))
        own = {r["record_id"]: r for r in records(data, stage="combined", student_id=sid)}
        for a in combined:
            rid = a["record_id"]
            notes = review_notes(a, own[rid], catalog[a["material_id"]])
            if notes:
                report["trace"][rid]["review_notes"] = {p: v["reason"] for p, v in notes.items()}
        result["student_report"] = report
    return result


def _report(sid, formal, combined, issues, current, catalog, total):
    """Run the official transition logic on one learner. Never read another learner's file."""

    def view(rows, problems):
        return dict(attempts=rows, students=[dict(student_id=sid, issues=problems)])

    extra = len(combined) - len(formal)
    changes = transitions(view(formal, issues), view(combined, current), {sid} if extra else set())
    old = {i["skill"]: i for i in issues}
    latest = {i["skill"]: i for i in current}
    groups = observations(combined)
    items = []
    for change in changes:
        skill = change["skill"]
        issue = latest.get(skill) or old[skill]
        observations_for_skill = [
            dict(
                record_id=row["record_id"],
                **{k: o[k] for k in ("line", "point_id", "verdict", "basis", "reason")},
            )
            for row, o in groups.get(skill, ())
        ]
        items.append(
            dict(
                **{k: v for k, v in change.items() if k != "student_id"},
                **{
                    k: issue[k]
                    for k in ("label", "paths", "alternative", "context_ids", "support_ids")
                },
                evidence=observations_for_skill,
            )
        )
    trace = {
        r["record_id"]: dict(
            repeat_of=r["repeat_of"],
            carried=r["carried"],
            review=r["review"],
            points={p["point_id"]: p["label"] for p in catalog[r["material_id"]]["rubric"]},
        )
        for r in combined
    }
    # Scope extra stems to this learner's current recommendations. No solutions or keys.
    practice = {
        q: "\n".join(filter(None, (catalog[q]["content"], catalog[q].get("options"))))
        for item in items
        for q in item["materials"]
        if catalog[q]["kind"] == "question"
    }
    return dict(
        supplement_count=extra,
        supplement_total=total,
        items=items,
        trace=trace,
        practice_questions=practice,
    )


def class_names(students, display_names=None):
    """Use class-local nicknames for anonymous records. Never fall back to logins or IDs."""
    first, last = "星云晴林青月千初晓小江雨知清沐书", "野舟禾川夏辰安竹遥远然言宁乐阳澄"
    names = {}
    for i, student in enumerate(students):
        key = student["student_id"]
        name = (display_names or {}).get(key) or student.get("display_name") or student.get("name")
        name = str(name or "").strip()
        if not name or key in name:
            name = first[i % len(first)] + last[(i // len(first) + i) % len(last)] + "同学"
        names[key] = name
    return names


def standing(values, sid, names, *, show_percent=False):
    """Rank on the displayed precision, dropping absent observations."""
    scores = {k: round(v * 100, 1) for k, v in values.items() if v is not None}
    own = scores.get(sid)
    bands = Counter(next(b for b in (90, 80, 70, 60, 0) if v >= b) for v in scores.values())
    leaders = []
    previous = None
    for i, user in enumerate(sorted(scores, key=scores.get, reverse=True)[:5]):
        if not i or scores[user] != previous:
            rank = i + 1
        previous = scores[user]
        leader = {"rank": rank, "name": names[user], "self": user == sid}
        if show_percent:
            leader["percent"] = scores[user]
        leaders.append(leader)
    return {
        "leaders": leaders,
        "percent": own,
        "rank": 1 + sum(v > own for v in scores.values()) if own is not None else None,
        "count": len(scores),
        "bands": dict(bands),
    }


def formal_progress(data, sid, display_names=None):
    """Same earned / possible denominator and primary theme as finals diagnosis."""
    group = next((s["class_id"] for s in data["students"] if s["student_id"] == sid), None)
    if not group:
        return None
    peers = class_names([s for s in data["students"] if s["class_id"] == group], display_names)
    themes = {
        m["material_id"]: m["indicator_ids"][0][:3]
        for m in data["materials"]
        if m["kind"] == "question" and m["indicator_ids"]
    }
    totals = defaultdict(lambda: defaultdict(Counter))
    items = defaultdict(Counter)
    for row in records(data, stage="formal", view="included"):
        who, mid = row["student_id"], row["material_id"]
        if who not in peers or not row["max_score"]:
            continue
        value = dict(earned=row["score"], possible=row["max_score"], count=1)
        totals["all"][who].update(value)
        if mid in themes:
            totals[themes[mid]][who].update(value)
        if who == sid:
            items[mid].update(value)
    ranks = {
        key: standing(
            {user: v["earned"] / v["possible"] for user, v in group.items()},
            sid,
            peers,
            show_percent=True,
        )
        for key, group in totals.items()
    }
    return dict(student_id=sid, items=dict(items), ranks=ranks)


def replay_standings(snapshot, sid, display_names=None):
    """Group by the authenticated student's class and the current test only."""
    members = {s["student_id"]: s["group_id"] for s in snapshot["students"]}
    if not members.get(sid):
        return {}
    names = class_names(
        [s for s in snapshot["students"] if s["group_id"] == members[sid]], display_names
    )
    scopes = defaultdict(set)
    for n in snapshot.get("knowledge_base", {}).get("curriculum_graph", {}).get("nodes", []):
        scopes[f"T{n['theme_index'] + 1:02d}"].update(n["knowledge_ids"])
        scopes["all"].update(n["knowledge_ids"])
    result = {}
    for node, people in snapshot["profiles"].items():
        rates = defaultdict(dict)
        for student, profile in people.items():
            if members.get(student) != members[sid]:
                continue
            values = {
                s["knowledge_id"]: s["mastery"]
                for s in profile["knowledge_states"]
                if s.get("mastery") is not None and s.get("evidence_count", 0) > 0
            }
            for scope, indicators in scopes.items():
                available = [values[k] for k in sorted(indicators) if k in values]
                if available:
                    rates[scope][student] = mean(available)
        result[node] = {key: standing(values, sid, names) for key, values in rates.items()}
    return result
