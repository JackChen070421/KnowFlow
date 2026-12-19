"""Operation-level risk. No classification, score or recommendation is overwritten."""

from collections import Counter, defaultdict
from functools import lru_cache
from itertools import product
from math import isfinite
from statistics import fmean

from ..beta import betainc, betappf
from .profiles import classify, observations

WEIGHTS = {"first": 1, "cross_node": 0.5, "same_node": 0.25}
SWEEP = (0, 0.25, 0.5, 0.75, 1)
GRID = tuple(product((2, 3, 4), (50, 60, 70), (1, 2)))
BASE = GRID.index((3, 50, 1))


@lru_cache(maxsize=2048)
def _probabilities(alpha, beta):
    # Cache only immutable, anonymous numerical quantities. Symmetry avoids
    # subtracting a CDF close to one when computing the upper tail.
    return tuple(
        round(p, 8)
        for p in (
            alpha / (alpha + beta),
            betappf(0.05, alpha, beta),
            betappf(0.95, alpha, beta),
            betainc(beta, alpha, 0.5),
        )
    )


def posterior(n, errors):
    """Beta(1,1) updated by integer or fractional likelihood contributions."""
    if not (isfinite(n) and isfinite(errors) and 0 <= errors <= n):
        raise ValueError("invalid evidence mass")
    if not n:
        return None
    a, b = 1 + errors, 1 + n - errors
    mean, low, high, tail = _probabilities(a, b)
    return dict(alpha=a, beta=b, mean=mean, interval90=[low, high], probability_above_half=tail)


def statistics(events):
    errors = [e for e in events if e["verdict"] == "error"]
    n = sum(e["weight"] for e in events)
    bad = sum(e["weight"] for e in errors)
    return dict(
        opportunities=len(events),
        errors=len(errors),
        distinct_items=len({e["material_id"] for e in events}),
        repeat_count=sum(e["weight"] < 1 for e in events),
        weighted_opportunities=n,
        weighted_errors=bad,
        equal=posterior(len(events), len(errors)),
        weighted=posterior(n, bad),
    )


def _sweep(events):
    """Counterfactual: give all reattempts the same weight, keeping first attempts."""
    values = []
    for w in SWEEP:
        weights = [1 if e["kind"] == "first" else w for e in events]
        n = sum(weights)
        bad = sum(v for v, e in zip(weights, events, strict=True) if e["verdict"] == "error")
        values.append(round((1 + bad) / (2 + n), 8) if n else None)
    return values


def _labels(nodes, category):
    if not nodes:
        return "no_observation", ()
    if not any(error for _, error in nodes):
        # A hint may still require follow-up even after some successes.
        return "no_error", ()
    if classify(nodes) != category:
        raise ValueError("diagnostic baseline changed")
    if len(nodes) == 1:
        return "one_observation", ()
    if category == "已改正":
        return "corrected", ()
    outcomes = tuple(classify(nodes, minimum=m, error_percent=p, recent=r) for m, p, r in GRID)
    if outcomes[BASE] != category:
        raise ValueError("default grid point does not match diagnosis")
    return "tested", outcomes


def sensitivity(nodes, category, scenarios=None):
    status, labels = _labels(nodes, category)
    freq = Counter(labels)
    if scenarios is not None:
        for scenario, label in zip(scenarios, labels or (category,) * len(GRID), strict=True):
            scenario["categories"][label] += 1
            scenario["changed"] += int(label != category)
    return dict(
        status=status,
        agreement=round(freq[category] / len(labels), 8) if labels else None,
        counts=dict(sorted(freq.items())),
    )


def backtest(estimates, target):
    """Freeze each student's history before target. Include correct-only skills."""
    eligible = observed = errors = peer_covered = 0
    students = set()
    losses = defaultdict(list)
    # Exactly one estimate per student and operation. Neither the student's
    # own evidence nor anyone's target observations enter the reference rate.
    pooled_n, pooled_errors = Counter(), Counter()
    for estimate in estimates:
        for e in estimate["evidence"]:
            if e["node_id"] < target:
                pooled_n[estimate["skill"]] += 1
                pooled_errors[estimate["skill"]] += int(e["verdict"] == "error")
    for estimate in estimates:
        events = estimate["evidence"]
        future = [e for e in events if e["node_id"] == target]
        observed += len(future)
        history = [e for e in events if e["node_id"] < target]
        if not history or not future:
            continue
        stats = statistics(history)
        students.add(estimate["student_id"])
        eligible += len(future)
        skill = estimate["skill"]
        n = pooled_n[skill] - stats["opportunities"]
        errors_elsewhere = pooled_errors[skill] - stats["errors"]
        if n:
            peer_covered += len(future)
        rate = (1 + errors_elsewhere) / (2 + n)
        probabilities = {"raw": stats["errors"] / stats["opportunities"], "peer_only": rate}
        for mode in ("equal", "weighted"):
            params = stats[mode]
            mass = params["alpha"] + params["beta"]
            probabilities[mode] = params["alpha"] / mass
            probabilities["peer_" + mode] = (params["alpha"] - 1 + 2 * rate) / mass
            if stats["repeat_count"]:
                probabilities["repeat_" + mode] = probabilities[mode]
        for e in future:
            y = int(e["verdict"] == "error")
            errors += y
            for method, p in probabilities.items():
                losses[method].append((p - y) ** 2)
    return dict(
        node_id=target,
        observed=observed,
        eligible=eligible,
        students=len(students),
        errors=errors,
        repeat_history=len(losses["repeat_equal"]),
        peer_covered=peer_covered,
        **{
            key: round(fmean(losses[key]), 8) if losses[key] else None
            for key in (
                "raw",
                "equal",
                "weighted",
                "repeat_equal",
                "repeat_weighted",
                "peer_only",
                "peer_equal",
                "peer_weighted",
            )
        },
    )


def _event(row, observation, index):
    previous = row["repeat_of"]
    kind = "first"
    if previous:
        prior = index[previous]
        if (prior["student_id"], prior["material_id"]) != (row["student_id"], row["material_id"]):
            raise ValueError("unrelated prior attempt")
        kind = "same_node" if prior["node_id"] == row["node_id"] else "cross_node"
    return dict(
        record_id=row["record_id"],
        material_id=row["material_id"],
        node_id=row["node_id"],
        verdict=observation["verdict"],
        kind=kind,
        weight=WEIGHTS[kind],
    )


def risk_view(snapshot):
    """Read exactly one validated diagnosis stage, with no access to later attempts."""
    scenarios = [
        dict(minimum=m, error_percent=p, recent=r, changed=0, categories=Counter())
        for m, p, r in GRID
    ]
    index = {r["record_id"]: r for r in snapshot["attempts"]}
    students = defaultdict(list)
    for row in snapshot["attempts"]:
        students[row["student_id"]].append(row)
    estimates = []
    for student in snapshot["students"]:
        sid = student["student_id"]
        groups = observations(students[sid])
        issues = {i["skill"]: i for i in student["issues"]}
        for skill in sorted(issues.keys() | groups.keys()):
            issue = issues.get(skill)
            entries = groups.get(skill, [])
            events = [
                _event(r, o, index) for r, o in entries if o["verdict"] in ("correct", "error")
            ]
            category = issue["category"] if issue else "未发现问题"
            nodes = [(e["node_id"], e["verdict"] == "error") for e in events]
            by_node = defaultdict(list)
            for event in events:
                by_node[event["node_id"]].append(event)
            estimates.append(
                dict(
                    student_id=sid,
                    skill=skill,
                    root_indicator=issue["root_indicator"]
                    if issue
                    else entries[0][1]["root_indicator"],
                    category=category,
                    in_diagnosis=issue is not None,
                    evidence=events,
                    summary=statistics(events),
                    by_node={n: statistics(g) for n, g in by_node.items()},
                    sensitivity=sensitivity(nodes, category, scenarios if issue else None),
                    repeat_sweep=_sweep(events),
                )
            )
    for scenario in scenarios:
        scenario["categories"] = dict(sorted(scenario["categories"].items()))
    targets = ("N02",) if snapshot["stage"] == "formal" else ("N02", "N03")
    return dict(
        dataset_id=snapshot["dataset_id"],
        stage=snapshot["stage"],
        version="1.0.0",
        diagnosis_version=snapshot["version"],
        settings=dict(prior=[1, 1], weights=WEIGHTS.copy(), repeat_sweep=list(SWEEP)),
        estimates=estimates,
        scenarios=scenarios,
        backtest=[backtest(estimates, node) for node in targets],
    )
