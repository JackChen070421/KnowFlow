"""Read-only web adapter for the independent four-node export format."""

from knowflow.diagnosis.finals.evaluation import (
    ANSWER,
    DIAG,
    check_output,
    crosscheck,
    event_order,
    exported_issue,
    frequency,
)
from knowflow.diagnosis.finals.pipeline import assess_attempts
from knowflow.io.finals import EVAL
from knowflow.io.finals_input import rostered_exports

NODES = ("H1", "N01", "H2", "N02")


def is_evaluation(data):
    return data.get("dataset_id") == EVAL and data.get("format") == "evaluation-exports"


def assess_rows(data, rows, catalog):
    if is_evaluation(data):
        return assess_attempts(rows, catalog, order=event_order, crosscheck=crosscheck)
    return assess_attempts(rows, catalog)


def add_frequency(item, issue):
    if issue and exported_issue(issue):
        item["frequency"] = frequency(issue["opportunities"], issue["errors"])


def load_evaluation(path, curriculum):
    roster, (headers, catalog, topics, events, _) = rostered_exports(path)
    if not roster or headers != [ANSWER, DIAG] or {e["node_id"] for e in events} != set(NODES):
        raise ValueError("unexpected evaluation templates or nodes")
    # Only reuse the authored map if it describes this package's own materials.
    keys = (
        "kind",
        "content",
        "answer",
        "indicator_ids",
        "involved_indicator_ids",
        "max_score",
        "rubric",
        "options",
    )

    def signature(materials):
        return {m["material_id"]: [m.get(k) for k in keys] for m in materials}

    if signature(catalog.values()) != signature(curriculum):
        raise ValueError("incompatible evaluation curriculum")
    check_output([e["output"] for e in events], [], catalog, topics)
    rows = []
    for number, event in enumerate(sorted(events, key=event_order), 2):
        output = event.pop("output")
        formal = event["node_id"] in ("N01", "N02")
        if event["student_id"] not in roster:
            raise ValueError("unknown evaluation student")
        scored = event["score"] is not None
        invalid = formal and not scored and not event["absent"]
        if invalid:
            event["flags"].append("invalid_points")
        rows.append(
            dict(
                **event,
                event_id=event["record_id"],
                class_id=output[2],
                answer_raw=output[8],
                process_raw=output[9],
                source="formal" if formal else "practice",
                source_row=number,
                revision=1,
                superseded_by=None,
                decision="included" if scored else "quarantined" if invalid else "unscored",
                status="scored" if scored else "not_attempted" if event["absent"] else "pending",
            )
        )
    return dict(
        dataset_id=EVAL,
        format="evaluation-exports",
        schema_version="1.0",
        students=[dict(student_id=s, class_id=c) for s, c in sorted(roster.items())],
        materials=list(catalog.values()),
        indicators=[dict(indicator_id=t) for t in topics],
        attempts=rows,
    )
