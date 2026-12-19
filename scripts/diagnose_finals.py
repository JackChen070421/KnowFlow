"""Build the local finals task 2 artifacts, or verify them by replaying from raw."""

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from knowflow.diagnosis.finals import analyze, export, verify  # noqa: E402
from knowflow.io import AdaptError, finals  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset-id", choices=finals.DATASETS, default=finals.PUBLIC)
    parser.add_argument("--verify", action="store_true", help="verify without rewriting")
    args = parser.parse_args()
    out = ROOT / "artifacts" / "diagnosis" / args.dataset_id
    try:
        data = finals.run(args.dataset_id, verify=True)
        if args.verify:
            result = verify(data, out)
        else:
            result = analyze(data)
            export(result, out)
    except (OSError, AdaptError, ValueError) as exc:
        print(
            f"Task 2 failed ({type(exc).__name__}). Check the selected batch, canonical snapshot and output files.",
            file=sys.stderr,
        )
        return 1
    view = result["formal"]
    print(
        "verified" if args.verify else "built",
        args.dataset_id,
        len(view["students"]),
        "students,",
        len(view["classes"]),
        "classes,",
        len(result["changes"]),
        "diagnosis rows",
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
