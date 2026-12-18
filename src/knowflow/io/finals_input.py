"""Finals CSV boundary. Preserve native IDs and verbatim answer evidence."""

import csv
import hashlib
import io
import re
from pathlib import Path

from .errors import AdaptError
from .mapping import OFFICIAL_COLUMNS, OFFICIAL_FILES

FILES = {**OFFICIAL_FILES, "supplement": "4_赛题数据/模拟学情数据/补充作答记录.csv"}
COLUMNS = {
    **OFFICIAL_COLUMNS,
    "materials": (*OFFICIAL_COLUMNS["materials"], "涉及指标"),
    "supplement": OFFICIAL_COLUMNS["records"],
}
KINDS = {"题目": "question", "学习卡": "card", "教材": "textbook"}
STATUS = {"已评分": "scored", "待评分": "pending", "未作答": "not_attempted"}
NODES = {"N01": "formal", "N02": "formal", "N03": "supplement"}


def read_tables(raw: Path):
    tables, sources = {}, []
    for name, rel in FILES.items():
        try:
            blob = (raw / rel).read_bytes()
            reader = csv.DictReader(io.StringIO(blob.decode("utf-8-sig"), newline=""), strict=True)
            header = reader.fieldnames or []
            if sorted(header) != sorted(COLUMNS[name]):
                raise AdaptError(f"{name}: header mismatch")
            rows = []
            for i, row in enumerate(reader, 2):
                if None in row or None in row.values():
                    raise AdaptError(f"{name}:{i}: invalid column count")
                rows.append(row)
        except (OSError, UnicodeError, csv.Error):
            raise AdaptError(f"{name}: cannot read UTF-8 CSV") from None
        tables[name] = rows
        sources.append(dict(path=rel, sha256=hashlib.sha256(blob).hexdigest(), rows=len(rows)))
    return tables, sources


def ids(value):
    return [v.strip() for v in value.split("、")] if value.strip() else []


def indicator(r):
    return dict(
        indicator_id=r["指标编号"],
        theme_id=r["主题编号"],
        theme=r["主题"],
        goal=r["主题目标"],
        description=r["观察指标"],
        standard_id=r["课标整理编号"],
        standard_pages=r["课标文件页／正文页"],
        textbook_pages=r["教材正文页"],
    )


def material(r):
    points = []
    for line in r["评分点"].splitlines():
        match = re.fullmatch(r"(\S+)\s+(.+?)\s+(\d+)分", line.strip())
        if not match:
            raise ValueError
        pid, label, score = match.groups()
        points.append(dict(point_id=pid, label=label, max_score=int(score)))
    return dict(
        material_id=r["材料编号"],
        theme_id=r["主题编号"],
        kind=KINDS[r["材料类型"]],
        format=r["题型"],
        content=r["题干或内容"],
        options=r["选项"],
        answer=r["参考答案"],
        explanation=r["参考解析"],
        max_score=int(r["满分"]) if r["满分"] else None,
        rubric=points,
        indicator_ids=ids(r["指标编号"]),
        involved_indicator_ids=ids(r["涉及指标"]),
        source=r["来源或资料文件"],
    )


def student(r):
    return dict(student_id=r["学生编号"], class_id=r["模拟班级编号"], grade=int(r["年级"]))


def node(r):
    return dict(
        node_id=r["节点编号"],
        kind=NODES[r["节点编号"]],
        date=r["模拟测验日期"],
        theme_ids=ids(r["已教及测量主题"]),
        description=r["说明"],
        material_ids=ids(r["可用题目编号"]),
    )


# Deliberately avoid NFKC: e.g. x² must never become x2.
SYMBOLS = str.maketrans("−－＋＝（）＜＞", "--+=()<>")


def normalize(text):
    return " ".join(text.translate(SYMBOLS).replace(">=", "≥").replace("<=", "≤").split())


def attempt(r):
    points = []
    for pair in re.split("[;；]", r["评分点得分"].strip()):
        if pair:
            pid, score = pair.split("=")
            points.append(dict(point_id=pid.strip(), score=int(score)))
    return dict(
        record_id=r["记录编号"],
        event_id=r["作答事件编号"],
        revision=int(r["修订版本"]),
        student_id=r["学生编号"],
        material_id=r["材料编号"],
        theme_id=r["主题编号"],
        node_id=r["节点编号"],
        submitted_at=r["模拟提交时间"],
        status=STATUS[r["评分状态"]],
        score=int(r["得分"]) if r["得分"] else None,
        max_score=int(r["满分"]),
        point_scores=points,
        answer_raw=r["学生最终作答"],
        process_raw=r["解答过程"],
        answer_normalized=normalize(r["学生最终作答"]),
        process_lines=[normalize(line) for line in r["解答过程"].splitlines() if line.strip()],
    )


def convert(tables, name, parse):
    for i, row in enumerate(tables[name], 2):
        try:
            item = parse(row)
        except (KeyError, ValueError, OverflowError):
            raise AdaptError(f"{name}:{i}: invalid field or scoring format") from None
        if parse is attempt:
            item.update(source="formal" if name == "records" else "supplement", source_row=i)
        yield item


def parse_inputs(raw):
    tables, sources = read_tables(raw)
    return dict(
        sources=sources,
        indicators=list(convert(tables, "course", indicator)),
        materials=list(convert(tables, "materials", material)),
        students=list(convert(tables, "students", student)),
        nodes=list(convert(tables, "nodes", node)),
        attempts=[*convert(tables, "records", attempt), *convert(tables, "supplement", attempt)],
    )
