"""Run or verify the independent exports entirely offline."""

import argparse
import json
from pathlib import Path

from knowflow.contracts import repo_root
from knowflow.diagnosis.finals.evaluation import evaluate


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    output = repo_root() / "artifacts/diagnosis/finals-eval"
    try:
        files, stats = evaluate(args.archive)
    except Exception as exc:
        raise SystemExit(f"Cannot validate evaluation package ({type(exc).__name__}).") from None
    if args.verify:
        if not all((output / name).read_bytes() == blob for name, blob in files.items()):
            raise SystemExit("Evaluation snapshot mismatch")
    else:
        output.mkdir(parents=True, exist_ok=True)
        for name, blob in files.items():
            tmp = output / (name + ".tmp")
            tmp.write_bytes(blob)
            tmp.replace(output / name)
    print("verified" if args.verify else "generated", json.dumps(stats, ensure_ascii=False))


if __name__ == "__main__":
    main()
