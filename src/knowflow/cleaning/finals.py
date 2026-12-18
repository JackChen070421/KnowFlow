"""Finals accounting rules. Never repair a score or infer mathematical ability here."""

from collections import Counter, defaultdict

from knowflow.io.errors import AdaptError
from knowflow.io.finals_input import normalize

BLOCKING = {
    "theme_mismatch",
    "outside_node",
    "max_mismatch",
    "out_of_range",
    "point_total",
    "point_range",
    "point_set",
    "status_conflict",
}


def index(rows, key):
    result = {r[key]: r for r in rows}
    if len(result) != len(rows):
        raise AdaptError(f"duplicate {key}")
    return result


def check_catalog(data):
    indicators = index(data["indicators"], "indicator_id")
    themes = {r["theme_id"] for r in indicators.values()}
    materials = index(data["materials"], "material_id")
    students = index(data["students"], "student_id")
    nodes = index(data["nodes"], "node_id")
    point_ids = set()
    questions = set()
    for m in materials.values():
        main = m["indicator_ids"]
        if (
            not set(main + m["involved_indicator_ids"]) <= indicators.keys()
            or any(indicators[i]["theme_id"] != m["theme_id"] for i in main)
            or (m["theme_id"] and m["theme_id"] not in themes)
        ):
            raise AdaptError("invalid material indicator reference")
        if m["kind"] == "question":
            questions.add(m["material_id"])
            if (
                len(main) != 1
                or not m["rubric"]
                or sum(p["max_score"] for p in m["rubric"]) != m["max_score"]
            ):
                raise AdaptError("invalid question rubric or primary indicator")
        elif m["rubric"] or m["max_score"] is not None:
            raise AdaptError("scored non-question")
        for p in m["rubric"]:
            if p["point_id"] in point_ids or not p["point_id"].startswith(m["material_id"] + "P"):
                raise AdaptError("invalid or duplicate rubric point")
            point_ids.add(p["point_id"])
    for n in nodes.values():
        if not set(n["theme_ids"]) <= themes or not set(n["material_ids"]) <= questions:
            raise AdaptError("invalid node scope reference")
    if set(nodes) != {"N01", "N02", "N03"}:
        raise AdaptError("expected formal N01/N02 and supplemental N03")
    return students, materials, nodes


def flags(r, m, node):
    found = []
    if r["theme_id"] != m["theme_id"]:
        found.append("theme_mismatch")
    if m["material_id"] not in node["material_ids"] or m["theme_id"] not in node["theme_ids"]:
        found.append("outside_node")
    if r["submitted_at"][:10] != node["date"]:
        found.append("date_review")
    if r["max_score"] != m["max_score"]:
        found.append("max_mismatch")
    score, points = r["score"], r["point_scores"]
    if r["status"] != "scored":
        if (
            score is not None
            or points
            or (r["status"] == "not_attempted" and (r["answer_normalized"] or r["process_lines"]))
        ):
            found.append("status_conflict")
        return found
    if score is None:
        found.append("status_conflict")
        return found
    if not 0 <= score <= r["max_score"]:
        found.append("out_of_range")
    rubric = {p["point_id"]: p["max_score"] for p in m["rubric"]}
    if {p["point_id"] for p in points} != rubric.keys() or len(points) != len(rubric):
        found.append("point_set")
    if any(not 0 <= p["score"] <= rubric.get(p["point_id"], -1) for p in points):
        found.append("point_range")
    if sum(p["score"] for p in points) != score:
        found.append("point_total")
    if not r["answer_normalized"]:
        found.append("missing_answer")
    if m["format"] == "解答题" and not r["process_lines"]:
        found.append("missing_process")
    if (
        m["format"] in {"填空题", "选择题"}
        and score < m["max_score"]
        and r["answer_normalized"]
        and normalize(m["answer"]) == r["answer_normalized"]
    ):
        found.append("answer_review")
    return found


def counts(rows):
    latest = [r for r in rows if r["decision"] != "superseded"]
    status = Counter(r["status"] for r in latest)
    decisions = Counter(r["decision"] for r in rows)
    return dict(
        rows=len(rows),
        events=len(latest),
        scored=status["scored"],
        pending=status["pending"],
        not_attempted=status["not_attempted"],
        included=decisions["included"],
        quarantined=decisions["quarantined"],
        superseded=decisions["superseded"],
        participants=len({r["student_id"] for r in latest}),
        repeats=sum("repeat_item" in r["flags"] for r in latest),
    )


def clean(data):
    students, materials, nodes = check_catalog(data)
    rows = data["attempts"]
    index(rows, "record_id")
    groups = defaultdict(list)
    for r in rows:
        node = nodes.get(r["node_id"])
        m = materials.get(r["material_id"])
        if (
            not node
            or node["kind"] != r["source"]
            or not m
            or m["kind"] != "question"
            or r["student_id"] not in students
        ):
            raise AdaptError(f"{r['source']}:{r['source_row']}: invalid reference or stage")
        r["flags"] = flags(r, m, node)
        groups[r["event_id"]].append(r)

    seen = set()
    for group in groups.values():
        index(group, "revision")
        if len({(r["student_id"], r["material_id"], r["node_id"]) for r in group}) != 1:
            raise AdaptError("inconsistent event identity")
        latest = max(group, key=lambda r: r["revision"])
        for r in group:
            r["superseded_by"] = None
            if r is not latest:
                r.update(decision="superseded", superseded_by=latest["record_id"])
            elif BLOCKING.intersection(r["flags"]):
                r["decision"] = "quarantined"
            else:
                r["decision"] = "included" if r["status"] == "scored" else "unscored"
            if r["source"] == "formal" and r["decision"] == "included":
                seen.add((r["student_id"], r["material_id"]))
    for r in rows:
        if (
            r["source"] == "supplement"
            and r["decision"] != "superseded"
            and (r["student_id"], r["material_id"]) in seen
        ):
            r["flags"].append("repeat_item")
    data["quality"] = {
        s: counts([r for r in rows if r["source"] == s]) for s in ("formal", "supplement")
    }
