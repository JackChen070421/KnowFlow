"""Replay formatting variations locally. Report aggregates only; never mutate M1."""

import argparse
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from knowflow.diagnosis.finals.catalog import PLAN  # noqa: E402
from knowflow.diagnosis.finals.steps import assess  # noqa: E402
from knowflow.io import finals  # noqa: E402
from knowflow.io.finals_input import normalize  # noqa: E402


def variations():
    prefix = r"^(\d+\.\s*)(?=x[=≤≥<>])"
    return {
        "parentheses": lambda s: re.sub(r"^(\s*)(\d+)\.", r"\1（\2）", s),
        "circled": lambda s: re.sub(r"^\s*(\d{1,2})\.", lambda m: chr(9311 + int(m[1])), s),
        "therefore": lambda s: re.sub(prefix, r"\1所以", s),
        "symbol": lambda s: re.sub(prefix, r"\1∴", s),
        "verbs": lambda s: s.replace("相加", "求和").replace("相减", "作差"),
        "dot": lambda s: s.replace("×", "·"),
        "fullwidth": lambda s: s.translate(str.maketrans("()+-=<>", "（）＋－＝＜＞")),
    }


def replay(data, stage, recognizer=assess):
    catalog = {m["material_id"]: m for m in data["materials"] if m["kind"] == "question"}
    missing = catalog.keys() - PLAN.keys()
    if missing:
        raise ValueError(f"{len(missing)} question IDs have no review plan")
    counts = Counter()
    for rec in finals.records(data, stage=stage):
        mat = catalog[rec["material_id"]]
        original = recognizer(rec, mat)
        lines = rec["process_lines"]
        for name, transform in variations().items():
            transformed = [transform(s) for s in lines]
            counts[name, "affected"] += transformed != lines
            # Apply the same line normalization used at import.
            variant = recognizer(dict(rec, process_lines=[normalize(s) for s in transformed]), mat)
            counts[name, "changed"] += variant != original
            for field in ("direct", "carried", "review"):
                counts[name, field] += len(variant[field])
    return {
        name: [counts[name, x] for x in ("affected", "changed", "direct", "carried", "review")]
        for name in variations()
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset-id", choices=finals.DATASETS, default=finals.PUBLIC)
    args = parser.parse_args()
    data = finals.run(args.dataset_id, verify=True)
    results = replay(data, "combined")
    print("variant affected changed direct carried review")
    for name, row in results.items():
        print(name, *row)
    return int(any(row[1] for row in results.values()))


if __name__ == "__main__":
    raise SystemExit(main())
