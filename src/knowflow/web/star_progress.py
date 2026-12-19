"""Student map projections. Only the viewer receives individual scores."""

from collections import Counter, defaultdict
from statistics import mean

from knowflow.io.finals import records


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


def standing(values, sid, names):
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
        leaders.append({"rank": rank, "name": names[user], "self": user == sid})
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
    themes = {m["material_id"]: m["indicator_ids"][0][:3]
              for m in data["materials"] if m["kind"] == "question" and m["indicator_ids"]}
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
        key: standing({user: v["earned"] / v["possible"] for user, v in group.items()}, sid, peers)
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
            values = {s["knowledge_id"]: s["mastery"] for s in profile["knowledge_states"]
                      if s.get("mastery") is not None and s.get("evidence_count", 0) > 0}
            for scope, indicators in scopes.items():
                available = [values[k] for k in sorted(indicators) if k in values]
                if available:
                    rates[scope][student] = mean(available)
        result[node] = {key: standing(values, sid, names) for key, values in rates.items()}
    return result
