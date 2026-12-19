"""Review unresolved steps locally. Network requests require --llm, replay is always offline."""

import argparse
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from knowflow.config import get_settings  # noqa: E402
from knowflow.diagnosis.finals import verify  # noqa: E402
from knowflow.diagnosis.finals.review_report import save, verify_review  # noqa: E402
from knowflow.diagnosis.finals.step_review import build, replay  # noqa: E402
from knowflow.io import AdaptError, finals  # noqa: E402
from knowflow.llm.client import build_client  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset-id", choices=finals.DATASETS, default=finals.PUBLIC)
    parser.add_argument(
        "--llm",
        action="store_true",
        help="use the configured model on abstract patterns, or select its cache with --verify",
    )
    parser.add_argument(
        "--verify",
        action="store_true",
        help="check saved labels and recompute files without network or writes",
    )
    args = parser.parse_args()
    root = ROOT / "artifacts" / "diagnosis" / args.dataset_id
    out = root / "步骤复核" / ("model" if args.llm else "offline")
    try:
        data = finals.run(args.dataset_id, verify=True)
        result = verify(data, root)
        if args.verify:
            review = verify_review(out, data, result)
        else:
            client = None
            if args.llm:
                client = build_client(get_settings(), temperature=0, max_tokens=400)
                if client is None:
                    print(
                        "Model unavailable. Check local settings or run without --llm.",
                        file=sys.stderr,
                    )
                    return 1
            review = build(data, result, client)
            replay(data, result, review)
            save(out, review, result)
    except (OSError, AdaptError, ValueError) as exc:
        print(
            f"Review failed ({type(exc).__name__}). Check batch, diagnosis and review files.",
            file=sys.stderr,
        )
        return 1
    print(
        "verified" if args.verify else "built",
        args.dataset_id,
        len(review["rows"]),
        "points,",
        len(review["decisions"]),
        "saved decisions",
        dict(Counter(q["route"] for q in review["rows"])),
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
