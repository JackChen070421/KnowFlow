"""Read-only, role-scoped projection. Never serialize the full data bundle."""

from knowflow.io.finals import DEMO, PUBLIC, records
from knowflow.web.evaluation import is_evaluation
from knowflow.web.star_progress import formal_progress, star_diagnosis


def project(data, account, display_names=None, allowed=None, *, books=()):
    teacher = account.role == "teacher"
    rows = records(data, stage="combined", view="audit" if teacher else "latest")
    evaluation = is_evaluation(data)
    quality = data.get("quality") if teacher else None
    if teacher and (evaluation or (allowed is not None and len(allowed) < len(data["students"]))):
        if allowed is not None:
            rows = [r for r in rows if r["student_id"] in allowed]
        quality = {}
        for stage in ("formal", "practice" if evaluation else "supplement"):
            group = [r for r in rows if r["source"] == stage]
            quality[stage] = dict(
                participants=len({r["student_id"] for r in group}), rows=len(group),
                events=len({r["event_id"] for r in group}),
                repeats=sum("repeat_item" in r["flags"] for r in group),
                **{k: sum(r["decision"] == k for r in group) for k in ("included","quarantined")},
                **{k: sum(r["status"] == k and r["decision"]=="unscored" for r in group)
                   for k in ("pending","not_attempted")},
            )
    if not teacher:
        rows = [r for r in rows if account.student_id and r["student_id"] == account.student_id]
    fields = [
        "record_id",
        "student_id",
        "node_id",
        "material_id",
        "status",
        "decision",
        "score",
        "max_score",
        "answer_raw",
        "process_raw",
        "point_scores",
    ]
    if teacher:
        fields.extend(["source_row", "revision", "flags", "superseded_by"])
    used = {r["material_id"] for r in rows}
    result = dict(
        dataset_id=data["dataset_id"],
        schema_version=data["schema_version"],
        role=account.role,
        quality=quality,
        questions={
            m["material_id"]: m["content"] for m in data["materials"] if m["material_id"] in used
        },
        attempts=[{key: r[key] for key in fields} for r in rows],
    )
    if (evaluation or data["dataset_id"] in (PUBLIC, DEMO)) and account.role == "student" and account.student_id:
        progress = formal_progress(data, account.student_id, display_names)
        if progress is not None:
            diagnosis = star_diagnosis(data, account.student_id, with_report=True)
            result["student_report"] = diagnosis.pop("student_report")
            progress.update(diagnosis, dataset_id=data["dataset_id"], books=sorted(books))
            result["star_progress"] = progress
    return result
