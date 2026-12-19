"""Read-only, role-scoped projection. Never serialize the full data bundle."""

from knowflow.io.finals import PUBLIC, records
from knowflow.web.star_progress import formal_progress, student_issues


def project(data, account):
    teacher = account.role == "teacher"
    rows = records(data, stage="combined", view="audit" if teacher else "latest")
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
        quality=data["quality"] if teacher else None,
        questions={
            m["material_id"]: m["content"] for m in data["materials"] if m["material_id"] in used
        },
        attempts=[{key: r[key] for key in fields} for r in rows],
    )
    if data["dataset_id"] == PUBLIC and account.role == "student" and account.student_id:
        progress = formal_progress(data, account.student_id)
        if progress is not None:
            progress["issues"] = student_issues(data, account.student_id)
            result["star_progress"] = progress
    return result
