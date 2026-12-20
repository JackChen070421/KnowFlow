"""Run a loopback-only student demonstration with a temporary account and journal."""

import argparse
import json
import secrets
import webbrowser
from pathlib import Path
from tempfile import TemporaryDirectory

from knowflow.contracts import repo_root
from knowflow.io import finals
from knowflow.web.auth import AuthStore, hash_password
from knowflow.web.server import create_server
from knowflow.web.star_progress import star_diagnosis


def choose_case(snapshot):
    """Prefer a directly observed recurring error. Never synthesize a transition."""
    if snapshot["dataset_id"] != finals.PUBLIC:
        raise ValueError("仅支持决赛公开数据。")
    fallback = None
    for sid in sorted(
        {r["student_id"] for r in finals.records(snapshot, stage="supplement", view="included")}
    ):
        report = star_diagnosis(snapshot, sid, with_report=True)["student_report"]
        for item in report["items"]:
            if item["change"] != "改判":
                continue
            if item["before"] == "待核实" and item["after"] == "持续存在":
                return sid
            fallback = fallback or sid
    if not fallback:
        raise ValueError("当前公开数据没有补充后改判的案例，请使用普通启动入口。")
    return fallback


def demo_server(snapshot, directory, password):
    sid = choose_case(snapshot)
    path = directory / "demo.json"
    student = dict(
        username="demo",
        role="student",
        student_id=sid,
        display_name="演示学生",
        **hash_password(password),
    )
    path.write_text(json.dumps({"version": 1, "users": [student]}), encoding="utf-8")
    return create_server(
        repo_root() / "data/interim" / finals.PUBLIC,
        snapshot,
        port=0,
        auth=AuthStore(path, sid),
        finals=True,
        journal_path=directory / "demo.sqlite3",
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    snapshot = finals.run(verify=True)
    with TemporaryDirectory(prefix="knowflow-report-") as temp:
        password = secrets.token_hex(4)
        with demo_server(snapshot, Path(temp), password) as server:
            url = f"http://localhost:{server.server_port}/login"
            print(f"学习报告演示  {url}\n临时用户名  demo    临时密码  {password}", flush=True)
            print("点击星图顶部的「学习报告」，选择「补充对比」。按 Ctrl+C 结束演示。", flush=True)
            if not args.no_browser:
                webbrowser.open(url)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass


if __name__ == "__main__":
    main()
