"""Versioned finals interface. Downstream consumers only need load() and records()."""

import hashlib
import json
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Literal

from jsonschema import Draft202012Validator

from knowflow.cleaning.finals import clean
from knowflow.contracts import repo_root

from .errors import AdaptError
from .finals_input import parse_inputs

PUBLIC = "finals-public"
EVAL = "finals-eval"
DEMO = "finals-demo"
DATASETS = (PUBLIC, EVAL)
VERSION = "2.0.0"


def records(
    data: dict,
    *,
    stage: Literal["formal", "supplement", "practice", "combined"] = "formal",
    view: Literal["included", "latest", "audit"] = "included",
    student_id: str | None = None,
) -> list[dict]:
    """Filter explicitly. Baseline never includes official supplemental attempts."""
    if stage not in ("formal", "supplement", "practice", "combined") or view not in (
        "included",
        "latest",
        "audit",
    ):
        raise ValueError("invalid stage or view")
    return [
        r
        for r in data["attempts"]
        if (stage == "combined" or r["source"] == stage)
        and (student_id is None or r["student_id"] == student_id)
        and (
            view == "audit"
            or (view == "latest" and r["decision"] != "superseded")
            or r["decision"] == "included"
        )
    ]


def _check(data, dataset_id):
    schema = json.loads(
        (repo_root() / "schemas/finals/dataset.schema.json").read_text(encoding="utf-8")
    )
    validator = Draft202012Validator(schema, format_checker=Draft202012Validator.FORMAT_CHECKER)
    error = next(validator.iter_errors(data), None)
    if error:
        raise AdaptError("schema error: " + "/".join(map(str, error.absolute_path)))
    if data["dataset_id"] != dataset_id:
        raise AdaptError("dataset mismatch")


def build(raw: Path, dataset_id: str = PUBLIC) -> dict:
    if dataset_id not in DATASETS or (
        raw.name in (*DATASETS, "official-v1") and raw.name != dataset_id
    ):
        raise AdaptError("invalid finals batch")
    data = dict(schema_version=VERSION, dataset_id=dataset_id, **parse_inputs(raw))
    clean(data)
    _check(data, dataset_id)
    return data


def _encoded(data):
    return (
        json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n"
    ).encode()


def _path(dataset_id, out):
    if dataset_id not in DATASETS:
        raise AdaptError("unknown finals batch")
    folder = out if out is not None else repo_root() / "data/interim" / dataset_id
    if folder.name in (*DATASETS, "official-v1") and folder.name != dataset_id:
        raise AdaptError("output batch mismatch")
    return folder / "dataset.json"


def load(dataset_id: str = PUBLIC, *, out: Path | None = None) -> dict:
    if dataset_id == DEMO:
        if out is not None:
            raise AdaptError("the bundled demo does not accept an alternate snapshot")
        path = repo_root() / "examples/finals-demo/dataset.json"
    else:
        path = _path(dataset_id, out)
    try:
        data = json.loads(path.read_bytes())
    except (OSError, ValueError):
        if dataset_id == DEMO:
            raise AdaptError("missing or invalid examples/finals-demo/dataset.json") from None
        raise AdaptError(
            "missing or invalid dataset.json; run scripts/build_canonical.py"
        ) from None
    _check(data, dataset_id)
    # Check relational invariants even when raw is unavailable to the consumer.
    expected = _encoded(data)
    clean(data)
    if _encoded(data) != expected:
        raise AdaptError("inconsistent decisions or quality totals")
    return data


def fingerprint(data):
    return dict(
        dataset_id=data["dataset_id"],
        schema_version=data["schema_version"],
        sha256=hashlib.sha256(_encoded(data)).hexdigest(),
        counts={
            k: len(data[k]) for k in ("students", "indicators", "materials", "nodes", "attempts")
        },
        quality=data["quality"],
    )


def run(
    dataset_id: str = PUBLIC,
    *,
    raw: Path | None = None,
    out: Path | None = None,
    verify: bool = False,
) -> dict:
    default_public = dataset_id == PUBLIC and raw is None
    path = _path(dataset_id, out)
    raw = raw if raw is not None else repo_root() / "data/raw" / dataset_id
    if path.resolve().is_relative_to(raw.resolve()):
        raise AdaptError("output must be outside raw")
    data = build(raw, dataset_id)
    payload = _encoded(data)
    if default_public:
        pin = repo_root() / "data/manifests/finals-public.expected.json"
        if fingerprint(data) != json.loads(pin.read_bytes()):
            raise AdaptError(
                "public data drift: check the official manifest and review the baseline"
            )
    if verify:
        if not path.is_file() or path.read_bytes() != payload:
            raise AdaptError("dataset.json missing, modified or stale")
    else:
        path.parent.mkdir(parents=True, exist_ok=True)
        if path.exists():
            load(dataset_id, out=out)
        f = NamedTemporaryFile(dir=path.parent, delete=False, suffix=".tmp")
        tmp = Path(f.name)
        try:
            with f:
                f.write(payload)
            tmp.replace(path)
        finally:
            tmp.unlink(missing_ok=True)
    return data


def command(args, verify):
    try:
        data = run(
            args.dataset_id,
            raw=Path(args.raw) if args.raw else None,
            out=Path(args.out) if args.out else None,
            verify=verify,
        )
    except (AdaptError, OSError) as exc:
        print(f"FINALS FAILED: {exc}")
        return 1
    print("VERIFY OK" if verify else "BUILD OK", data["dataset_id"], data["schema_version"])
    print(json.dumps(data["quality"], sort_keys=True))
    return 0
