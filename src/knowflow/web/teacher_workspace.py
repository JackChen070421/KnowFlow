"""Read-only, role-scoped views over the local finals diagnosis."""

import json
from collections import defaultdict
from functools import cached_property

from jsonschema import Draft202012Validator

from knowflow.contracts import repo_root
from knowflow.diagnosis.finals.pipeline import EXTRA_NODES
from knowflow.diagnosis.finals.profiles import comparisons, diagnose, metric, observations
from knowflow.diagnosis.finals.step_review import review_notes
from knowflow.diagnosis.finals.teaching import HINTS, PROBES, ROOT_HINTS
from knowflow.io.finals import PUBLIC, records

from .auth import Account
from .companion import PRESETS
from .companion_advice import TOPIC
from .evaluation import NODES, add_frequency, assess_rows, is_evaluation
from .finals import project
from .teacher_behavior import behavior
from .teacher_queries import ask

REQUEST = Draft202012Validator(
    json.loads((repo_root() / "schemas/finals/teacher.schema.json").read_bytes())
)
PRIORITY = ["持续存在", "待核实", "偶发", "已改正", "无法判断", "未发现问题"]


# Teaching navigation only. Never infer a skill from a whole indicator or topic.
def concept(skill):
    return TOPIC.get(skill)


def stats(rows):
    m = metric(rows)
    return {k: m[k] for k in ("records", "score", "possible", "rate")}


def split(rows):
    groups = defaultdict(list)
    for r in rows:
        groups[r["student_id"]].append(r)
    return dict(groups)


def ref(a):
    return {
        k: a[k]
        for k in (
            "record_id",
            "node_id",
            "material_id",
            "score",
            "possible",
            "repeat_of",
            "direct",
            "carried",
            "review",
        )
    }


class Workspace:
    def __init__(self, data, auth, journal):
        self.data, self.auth, self.journal = data, auth, journal
        self.evaluation = is_evaluation(data)
        self.roster = {s["student_id"]: s["class_id"] for s in data.get("students", [])}
        self.catalog = {m["material_id"]: m for m in data.get("materials", [])}
        self.indicators = {i["indicator_id"] for i in data.get("indicators", [])}

    def allowed(self, account):
        classes = self.auth.teacher_classes(account, set(self.roster.values()))
        return {sid for sid, c in self.roster.items() if c in classes}

    @cached_property
    def sources(self):
        return {r["record_id"]: r for r in records(self.data, stage="combined")}

    @cached_property
    def stages(self):
        full = assess_rows(self.data, self.sources.values(), self.catalog)
        # Practice may precede a test. Keep all practice links out of formal results.
        if self.evaluation:
            formal = assess_rows(self.data, records(self.data), self.catalog)
        else:
            formal = [a for a in full if a["node_id"] in ("N01", "N02")]
        return {
            "first": split(a for a in formal if a["node_id"] == "N01"),
            "formal": split(formal),
            "combined": split(full),
        }

    @cached_property
    def issues(self):
        exposure = {
            stage: split(
                r
                for r in records(
                    self.data, stage="combined" if stage == "combined" else "formal", view="audit"
                )
                if not r.get("absent") and (stage != "first" or r["node_id"] == "N01")
            )
            for stage in self.stages
        }
        return {
            stage: {
                sid: sorted(
                    diagnose(rows, self.catalog, self.indicators, exposure[stage][sid]),
                    key=lambda i: (PRIORITY.index(i["category"]), -i["errors"], i["skill"]),
                )
                for sid, rows in group.items()
            }
            for stage, group in self.stages.items()
        }

    def rows(self, sid, stage):
        return self.stages[stage].get(sid, [])

    def diagnoses(self, sid, stage):
        return self.issues[stage].get(sid, [])

    @property
    def books(self):
        if self.data["dataset_id"] != PUBLIC:
            return {}
        raw = (repo_root() / "data/raw" / PUBLIC).resolve()
        books = {}
        for mid, material in self.catalog.items():
            if material["kind"] != "textbook" or not material.get("source"):
                continue
            path = (raw / material["source"]).resolve()
            if path.is_relative_to(raw) and path.suffix.lower() == ".pdf" and path.is_file():
                books[mid] = path
        return books

    def groups(self, allowed, stage):
        groups = {}
        for sid in sorted(allowed):
            for issue in self.diagnoses(sid, stage):
                if not issue["errors"] or issue["category"] == "已改正":
                    continue
                key = issue["skill"]
                group = groups.setdefault(key, dict(skill=key, label=issue["label"], ids=[]))
                group["ids"].append(sid)
        shared = [g for g in groups.values() if len(g["ids"]) > 1]
        return dict(groups=sorted(shared, key=lambda g: (-len(g["ids"]), g["skill"])))

    def bootstrap(self, allowed):
        names = self.auth.student_display_names()
        students = [
            dict(
                id=sid,
                name=names.get(sid, sid),
                classroom=self.roster[sid],
                **stats(self.rows(sid, "formal")),
            )
            for sid in sorted(allowed)
        ]
        return dict(
            dataset_id=self.data["dataset_id"],
            students=students,
            books=sorted(self.books),
            providers={k: dict(label=v["label"], model=v["model"]) for k, v in PRESETS.items()},
        )

    def profile(self, sid, stage, days):
        baseline = self.rows(sid, "first" if stage == "first" else "formal")
        rows = self.rows(sid, stage)
        issues = [dict(i, focus=concept(i["skill"])) for i in self.diagnoses(sid, stage)]
        for issue in issues:
            if self.evaluation and stage == "combined":
                add_frequency(issue, issue)
            if issue["plan"]["probe"]:
                source = PROBES[issue["skill"]]
                issue["probe_guide"] = {k: source[k] for k in ("solution", "check")}
        changes = []
        if stage == "combined":
            before = {i["skill"]: i for i in self.diagnoses(sid, "formal")}
            after = {i["skill"]: i for i in issues}
            for skill in sorted(before.keys() | after.keys()):
                a = before.get(skill, {}).get("category", "未发现问题")
                b = after.get(skill, {}).get("category", "未发现问题")
                added = [
                    r["record_id"]
                    for r, o in observations(rows).get(skill, [])
                    if r["node_id"] in EXTRA_NODES
                ]
                if a != b or added:
                    changes.append(
                        dict(
                            skill=skill,
                            label=(after.get(skill) or before[skill])["label"],
                            before=a,
                            after=b,
                            refs=added,
                        )
                    )
        seen = observations(rows)
        return dict(
            id=sid,
            stage=stage,
            overall=stats(baseline),
            themes={
                t: stats([a for a in baseline if a["loss_indicator"].startswith(t)])
                for t in ("T00", "T01", "T02", "T03")
            },
            nodes={
                n: stats([a for a in rows if a["node_id"] == n])
                for n in sorted({a["node_id"] for a in rows}, key=NODES.index if self.evaluation else None)
            },
            issues=issues,
            changes=changes,
            refs=[ref(r) for r in rows],
            signals=[
                dict(
                    skill=k,
                    focus=concept(k),
                    record=r["record_id"],
                    verdict=o["verdict"],
                    point=o["point_id"],
                    line=o["line"],
                )
                for k, items in seen.items()
                for r, o in items
            ],
            has_supplement=any(a["node_id"] in EXTRA_NODES for a in self.rows(sid, "combined")),
            behavior=behavior(self.journal, self.auth, sid, days),
        )

    def evidence(self, sid, stage, rid):
        a = next((a for a in self.rows(sid, stage) if a["record_id"] == rid), None)
        if not a:
            raise LookupError
        r = self.sources[rid]
        return dict(
            **ref(a),
            question=self.catalog[r["material_id"]]["content"],
            answer=r.get("answer_raw", ""),
            process=r.get("process_raw", ""),
            lines=r["process_lines"],
            scores=r["point_scores"],
            observations=a["observations"],
            review_notes=review_notes(a, r, self.catalog[r["material_id"]]),
        )

    def comparison_data(self, allowed, stage):
        nodes = ["N01"] if stage == "first" else ["N01", "N02"]
        people = [dict(student_id=s, class_id=self.roster[s]) for s in sorted(allowed)]
        traces = [
            row
            for s in sorted(allowed)
            for row in self.rows(s, "formal")
            if row["node_id"] in nodes
        ]
        return comparisons(traces, people, nodes)

    def pairs(self, allowed, stage):
        return self.comparison_data(allowed, stage)[1]

    def classrooms(self, allowed, stage):
        # Restrict BEFORE comparison. Never project student IDs or raw traces to this view.
        def side_summary(side):
            causes = []
            for c in side["causes"]:
                if not c["affected"]:
                    continue
                prompts = HINTS.get(c["skill"], ROOT_HINTS[c["root_indicator"]])
                causes.append(
                    dict(
                        label=c["label"],
                        affected=c["affected"],
                        students=c["students"],
                        errors=c["errors"],
                        opportunities=c["opportunities"],
                        teaching=" ".join(prompts),
                    )
                )
            return dict(
                id=side["class_id"],
                score=side["score"],
                possible=side["possible"],
                rate=side["rate"],
                causes=causes,
            )

        groups, _ = self.comparison_data(allowed, stage)
        return [
            dict(
                node=g["node_id"],
                theme=g["theme_id"],
                gap=g["rate_gap"],
                sides=[side_summary(s) for s in g["sides"]],
            )
            for g in groups
        ]

    def compare(self, sid, peer, stage):
        if sid == peer:
            raise ValueError

        def index(s):
            group = defaultdict(list)
            for r in self.rows(s, stage):
                group[(r["node_id"], r["material_id"])].append(ref(r))
            return group

        left, right = index(sid), index(peer)
        result = [
            dict(node=n, item=q, left=left[n, q], right=right[n, q])
            for n, q in sorted(left.keys() & right.keys())
        ]

        def difference(item):
            def mistakes(s):
                return {
                    o["skill"]
                    for a in self.rows(s, stage)
                    if a["node_id"] == item["node"] and a["material_id"] == item["item"]
                    for o in a["observations"]
                    if o["verdict"] == "error"
                }

            x, y = mistakes(sid), mistakes(peer)
            return (not (x and y and x != y), not bool(x or y))

        candidate = next(iter(self.pairs({sid, peer}, stage)), None)

        def summary(student):
            baseline = stats(self.rows(student, "first" if stage == "first" else "formal"))
            issues = [
                {key: i[key] for key in ("skill", "label", "category")}
                for i in self.diagnoses(student, stage)
                if i["errors"]
            ]
            result = dict(records=baseline["records"], rate=baseline["rate"], issues=issues[:2])
            if candidate:
                side = next(s for s in candidate["sides"] if s["student_id"] == student)
                result["topic"] = dict(
                    node=candidate["node_id"],
                    theme=candidate["theme_id"],
                    score=side["score"],
                    possible=side["possible"],
                    cause=side["causes"][0]["label"],
                )
            return result

        result.sort(key=difference)
        if candidate:
            keys = {
                (a["node_id"], a["material_id"])
                for a in self.rows(sid, "formal")
                if a["node_id"] == candidate["node_id"]
                and a["loss_indicator"][:3] == candidate["theme_id"]
            }
            result.sort(key=lambda item: (item["node"], item["item"]) not in keys)
        return dict(students=[sid, peer], items=result, summaries=[summary(sid), summary(peer)])

    def request(self, account, op, p):
        allowed = self.allowed(account)
        if not allowed:
            raise PermissionError
        if self.evaluation and p.get("key"):
            raise PermissionError
        if not REQUEST.is_valid(p):
            raise ValueError
        if op == "bootstrap":
            return self.bootstrap(allowed)
        classroom = p.get("classroom")
        if classroom:
            allowed = {s for s in allowed if self.roster[s] == classroom}
        if not allowed or any(p.get(k) and p[k] not in allowed for k in ("student", "peer")):
            raise PermissionError
        sid = p.get("student")
        stage = p.get("stage", "formal")
        if op == "classrooms":
            return dict(comparisons=self.classrooms(allowed, stage))
        if op == "groups":
            return self.groups(allowed, stage)
        if op == "ask" and p.get("question", "").strip():
            return ask(self, allowed, p, stage)
        if not sid:
            raise ValueError
        if op == "student":
            return self.profile(sid, stage, p.get("days", 7))
        if op == "preview":
            # Select only the student projection. Never issue a session or open their journal.
            viewer = Account("", "student", sid, "")
            return project(self.data, viewer, self.auth.student_display_names(), books=self.books)
        if op == "evidence":
            return self.evidence(sid, stage, p.get("record"))
        if op == "compare" and p.get("peer"):
            return self.compare(sid, p["peer"], stage)
        raise ValueError
