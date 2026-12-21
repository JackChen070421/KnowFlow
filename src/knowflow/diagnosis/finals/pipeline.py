"""Generate and verify both R2 snapshots and the eight-column official table locally."""

import csv
import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from jsonschema import Draft202012Validator

from knowflow.contracts import repo_root
from knowflow.io import finals

from .catalog import operations
from .profiles import ACTIONS, comparisons, observations, profiles
from .risk import risk_view
from .steps import assess

HEADER = (
    "学生编号",
    "失分指标",
    "根因指标",
    "错因说明",
    "判断类别",
    "依据记录编号",
    "补充记录后的判断类别",
    "建议或补测材料编号",
)


def attempt_order(r):
    return r["node_id"], r["submitted_at"], r["record_id"]


def assess_attempts(records, catalog, *, order=attempt_order, crosscheck=None):
    """Link repeat attempts within the caller's stage and student scope."""
    rows = []
    previous = {}
    for record in sorted(records, key=order):
        row = assess(record, catalog[record["material_id"]], crosscheck=crosscheck)
        key = (row["student_id"], row["material_id"])
        row["repeat_of"] = previous.get(key)
        previous[key] = row["record_id"]
        rows.append(row)
    return rows


def snapshot(data, stage):
    catalog = {m["material_id"]: m for m in data["materials"]}
    audit = sorted(finals.records(data, stage=stage, view="audit"), key=attempt_order)
    rows = assess_attempts(finals.records(data, stage=stage), catalog)
    nodes = ["N01", "N02"] if stage == "formal" else ["N01", "N02", "N03"]
    students, classes = profiles(data, rows, audit, nodes, catalog)
    groups, pairs = comparisons(rows, students, nodes)
    quality = {k: v for k, v in data["quality"].items() if stage == "combined" or k == "formal"}
    quality["repeat_counts"] = {
        n: sum(r["node_id"] == n and bool(r["repeat_of"]) for r in rows) for n in nodes
    }
    quality["audit"] = [
        dict(
            record_id=r["record_id"],
            student_id=r["student_id"],
            decision=r["decision"],
            flags=r["flags"],
            status=r["status"],
            source=r["source"],
            source_row=r.get("source_row"),
            superseded_by=r.get("superseded_by"),
        )
        for r in audit
        if r["decision"] != "included" or r["flags"]
    ]
    return dict(
        version="1.2.0",
        dataset_id=data["dataset_id"],
        stage=stage,
        quality=quality,
        students=students,
        classes=classes,
        attempts=rows,
        comparisons=groups,
        pairs=pairs,
    )


def unique(values):
    return list(dict.fromkeys(values))


EXTRA_NODES = ("N03", "H1", "H2")


def stage_counts(entries):
    valid = [(row, o) for row, o in entries if o["verdict"] in {"error", "correct"}]
    return {
        stage: dict(opportunities=len(group), errors=sum(o["verdict"] == "error" for _, o in group))
        for stage, group in (
            ("formal", [(r, o) for r, o in valid if r["node_id"] not in EXTRA_NODES]),
            ("supplement", [(r, o) for r, o in valid if r["node_id"] in EXTRA_NODES]),
            ("combined", valid),
        )
    }


def transitions(formal, combined, participants):
    traces = combined["attempts"]
    new = {a["record_id"] for a in traces if a["node_id"] in EXTRA_NODES}
    changes = []
    for left, right in zip(formal["students"], combined["students"], strict=True):
        sid = left["student_id"]
        by_skill = observations([t for t in traces if t["student_id"] == sid])
        old = {i["skill"]: i for i in left["issues"]}
        now = {i["skill"]: i for i in right["issues"]}
        for skill in sorted(old.keys() | now.keys()):
            before = old.get(skill)
            after = now.get(skill)
            a = before["category"] if before else "未发现问题"
            b = after["category"] if after else "未发现问题"
            if a == b == "未发现问题":
                continue
            item = after or before
            added = [
                t["record_id"]
                for t in traces
                if t["student_id"] == sid
                and t["record_id"] in new
                and any(o["skill"] == skill for o in t["observations"])
            ]
            ids = unique(
                [
                    r
                    for entry in ((before, after) if added or a != b else (before,))
                    if entry
                    for r in entry["evidence_ids"] + entry["support_ids"]
                ]
                + added
            )
            updated = sid in participants
            change = (
                "无补充记录"
                if not updated
                else "改判"
                if a != b
                else "同类证据增加"
                if added
                else "无相关新证据"
            )
            counts = stage_counts(by_skill.get(skill, []))
            base, extra, total = counts["formal"], counts["supplement"], counts["combined"]
            start = (
                before["explanation"]
                if before
                else (
                    f"{item['label']}。正式阶段可观察{base['opportunities']}次，错{base['errors']}次。"
                )
            )
            end = ""
            if updated and (added or a != b):
                end = (
                    f"新增可观察{extra['opportunities']}次，错{extra['errors']}次。"
                    f"累计可观察{total['opportunities']}次，错{total['errors']}次。"
                )
                if not extra["opportunities"]:
                    end += "新增记录仅供核查。"
                elif not after:
                    end += "新增观察均正确，暂未发现该问题。"
                elif not before and not total["errors"]:
                    end += "疑点尚需核实。"
                new_repeats = sum(
                    bool(r["repeat_of"])
                    for r, o in by_skill.get(skill, [])
                    if r["node_id"] in EXTRA_NODES and o["verdict"] in {"correct", "error"}
                )
                if new_repeats:
                    end += f"新增观察中有{new_repeats}次为同题重做。"
            elif updated:
                end = "新增可观察0次，新增错误0次，维持原判。"
            changes.append(
                dict(
                    student_id=sid,
                    skill=skill,
                    root_indicator=item["root_indicator"],
                    loss_indicators=sorted(
                        {v for entry in (before, after) if entry for v in entry["loss_indicators"]}
                    ),
                    before=a,
                    after=b if updated else "",
                    evidence_ids=ids,
                    added_ids=added,
                    change=change,
                    plan=after["plan"] if after else None,
                    plan_before=before["plan"] if before else None,
                    action_before=ACTIONS[a],
                    action_after=ACTIONS[b] if updated else "",
                    materials_before=before["materials"] if before else [],
                    materials=after["materials"]
                    if after and b != "未发现问题"
                    else before["materials"]
                    if before
                    else [],
                    counts=counts,
                    explanation_before=start,
                    explanation_after=end,
                )
            )
    return changes


def analyze(data):
    formal = snapshot(data, "formal")
    combined = snapshot(data, "combined")
    participants = {
        a["student_id"] for a in finals.records(data, stage="supplement", view="latest")
    }
    result = dict(
        formal=formal,
        combined=combined,
        changes=transitions(formal, combined, participants),
        risk={"formal": risk_view(formal), "combined": risk_view(combined)},
    )
    validate(result, data)
    return result


def validate(result, data):
    schema = json.loads((repo_root() / "schemas/finals/diagnosis.schema.json").read_bytes())
    check = Draft202012Validator(schema)
    risk_check = Draft202012Validator(
        json.loads((repo_root() / "schemas/finals/risk.schema.json").read_bytes())
    )
    catalog = {m["material_id"]: m for m in data["materials"]}
    indicators = {i["indicator_id"] for i in data["indicators"]}
    for stage in ("formal", "combined"):
        view = result[stage]
        if (
            next(check.iter_errors(view), None)
            or view["stage"] != stage
            or view["dataset_id"] != data["dataset_id"]
        ):
            raise ValueError("invalid diagnosis output schema or batch")
        records = {r["record_id"]: r for r in finals.records(data, stage=stage)}
        if (
            len(records) != len(view["attempts"])
            or {r["record_id"] for r in view["attempts"]} != records.keys()
        ):
            raise ValueError("attempt set mismatch")
        last = {}
        ordered = sorted(
            records.values(), key=lambda r: (r["node_id"], r["submitted_at"], r["record_id"])
        )
        for row, ref in zip(view["attempts"], ordered, strict=True):
            key = (ref["student_id"], ref["material_id"])
            if (
                row["record_id"] != ref["record_id"]
                or row["repeat_of"] != last.get(key)
                or row["material_id"] != key[1]
                or row["node_id"] != ref["node_id"]
            ):
                raise ValueError("inconsistent time order or repeat reference")
            last[key] = row["record_id"]
            if row["operations"] != operations(key[1], row["observations"]) or set(
                row["direct"]
            ) != {o["point_id"] for o in row["observations"] if o["verdict"] == "error"}:
                raise ValueError("inconsistent evidence")

            src = records[row["record_id"]]
            if src["student_id"] != row["student_id"] or src["score"] != row["score"]:
                raise ValueError("invalid trace")
            actual = row["direct"] + row["carried"] + row["review"]
            limits = {p["point_id"]: p["max_score"] for p in catalog[src["material_id"]]["rubric"]}
            lost = {
                p["point_id"] for p in src["point_scores"] if p["score"] < limits[p["point_id"]]
            }
            if len(actual) != len(set(actual)) or set(actual) != lost:
                raise ValueError("invalid rubric classification")
            if any(
                o["point_id"] not in limits
                or o["root_indicator"] not in indicators
                or (o["line"] or 0) > len(src["process_lines"])
                for o in row["observations"]
            ):
                raise ValueError("invalid indicator or line reference")
        risk = result.get("risk", {}).get(stage)
        if not risk_check.is_valid(risk) or risk != risk_view(view):
            raise ValueError("invalid operation risk, history or sensitivity")
        if {s["student_id"] for s in view["students"]} != {
            s["student_id"] for s in data["students"]
        }:
            raise ValueError("missing student profile")
        for profile in view["students"]:
            student_rows = [r for r in view["attempts"] if r["student_id"] == profile["student_id"]]
            groups = observations(student_rows)
            for issue in profile["issues"]:
                entries = groups.get(issue["skill"], [])
                if any(
                    issue[field] != [r["record_id"] for r, o in entries if o["verdict"] in verdicts]
                    for field, verdicts in [
                        ("correct_ids", {"correct"}),
                        ("error_ids", {"error"}),
                        ("hint_ids", {"indirect", "unresolved"}),
                    ]
                ):
                    raise ValueError("incorrect evidence role")
                seen = [r for r, o in entries if o["verdict"] in {"correct", "error"}]
                if (
                    issue["opportunities"] != len(seen)
                    or issue["distinct_items"] != len({r["material_id"] for r in seen})
                    or issue["repeat_ids"] != [r["record_id"] for r in seen if r["repeat_of"]]
                    or set(issue["evidence_ids"])
                    != {r["record_id"] for r, _ in entries} | set(issue["context_ids"])
                ):
                    raise ValueError("inconsistent operation statistics")
                if (
                    issue["errors"] > issue["opportunities"]
                    or len(issue["error_ids"]) != issue["errors"]
                ):
                    raise ValueError("inconsistent opportunity count")
                if not set(issue["error_ids"]) <= set(issue["evidence_ids"]) or not all(
                    r in records and records[r]["student_id"] == profile["student_id"]
                    for r in issue["evidence_ids"] + issue["support_ids"]
                ):
                    raise ValueError("student reference outside stage")
    records = {r["record_id"]: r for r in finals.records(data, stage="combined")}
    students = {s["student_id"] for s in data["students"]}
    for change in result["changes"]:
        relevant = observations(
            [a for a in result["combined"]["attempts"] if a["student_id"] == change["student_id"]]
        ).get(change["skill"], [])
        if change["counts"] != stage_counts(relevant) or change["added_ids"] != [
            a["record_id"] for a, _ in relevant if a["node_id"] in EXTRA_NODES
        ]:
            raise ValueError("inconsistent supplemental counts")
        if (
            not change["evidence_ids"]
            or change["student_id"] not in students
            or not set(change["materials"] + change["materials_before"]) <= catalog.keys()
            or not {change["root_indicator"], *change["loss_indicators"]} <= indicators
            or not all(
                k in records and records[k]["student_id"] == change["student_id"]
                for k in change["evidence_ids"]
            )
            or not all(records[k]["source"] == "supplement" for k in change["added_ids"])
        ):
            raise ValueError("invalid diagnosis references")


def table(changes):
    out = io.StringIO(newline="")
    writer = csv.writer(out)
    writer.writerow(HEADER)
    for c in changes:
        text = c["explanation_before"]
        if c["explanation_after"]:
            text += "加入补充记录后，" + c["explanation_after"]
        writer.writerow(
            (
                c["student_id"],
                "、".join(c["loss_indicators"]),
                c["root_indicator"],
                text,
                c["before"],
                "、".join(c["evidence_ids"]),
                c["after"],
                "、".join(c["materials"]),
            )
        )
    return out.getvalue().encode("utf-8-sig")


def encoded(value):
    return (json.dumps(value, ensure_ascii=False, sort_keys=True, indent=2) + "\n").encode()


def files(result):
    from .audit import coverage, review_list
    from .report import report
    from .risk_report import risk_files
    from .teaching import CURRICULUM

    return {
        "指标前置与步骤.json": encoded(CURRICULUM),
        "formal.json": encoded(result["formal"]),
        "combined.json": encoded(result["combined"]),
        "changes.json": encoded(
            dict(dataset_id=result["formal"]["dataset_id"], changes=result["changes"])
        ),
        "诊断结果表.csv": table(result["changes"]),
        "诊断核查摘要.md": report(result).encode(),
        "逐题核查.csv": coverage(result),
        "待复核明细.csv": review_list(result),
        "formal_risk.json": encoded(result["risk"]["formal"]),
        "combined_risk.json": encoded(result["risk"]["combined"]),
        **risk_files(result),
    }


def export(result, out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    payload = files(result)
    with TemporaryDirectory(dir=out) as folder:
        for name, content in payload.items():
            (Path(folder) / name).write_bytes(content)
        for name in payload:
            (Path(folder) / name).replace(out / name)


def verify(data, out):
    result = analyze(data)
    for name, payload in files(result).items():
        path = out / name
        if not path.is_file() or path.read_bytes() != payload:
            raise ValueError("输出缺失或与复算不一致 " + name)
    return result
