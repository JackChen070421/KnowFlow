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


# Independent raw exports have different templates and no N03. Keep this boundary
# separate from parse_inputs; no fallback to another batch's records.
def eval_answer(text, key):
    import unicodedata

    text = "".join(unicodedata.normalize("NFC", normalize(str(text))).split())
    text = "".join(chr(ord(c) - 65248) if "！" <= c <= "～" else c for c in text)
    text = normalize(text).lower().replace("^2", "²")
    if text in ("a", "b", "c", "d"):
        return text.upper()
    for variable, keys in (
        ("x", ("Q019", "Q020", "Q023", "Q024", "Q029")),
        ("y", ("Q030", "Q032", "Q035")),
    ):
        if key in keys:
            text = text.removeprefix(variable + "=")
    return text


def eval_lines(work):
    """Rejoin spaced operators, preserving OCR blanks between complete expressions."""
    result = []
    for raw in re.split(r"[；;\r\n]+", work):
        s = normalize(raw)
        if not s:
            continue
        s = re.sub(r" (?P<op>[+\-×÷*/=<>≤≥]) ", r"\g<op>", s)
        s = re.sub(r"(?<=[：:，,]) +", "", s)
        # Separators in collapsed scans occur between complete tokens. Leave
        # typographic spaces before units and between an equation and its label.
        s = re.sub(
            r"(?<=[\dxayb)人元支本只]) +(?=由[①②③④]|[①②③④\d(=a-z+-]|[\u4e00-\u9fff]{2})", "\n", s
        )
        result.extend(s.splitlines())
    return result


def scan_excerpt(work, mid):
    """Quote the actual concluding passage. Never solve or infer a missing final answer."""
    lines = [s for s in work.splitlines() if s.strip()]
    if not lines:
        return ""
    # A system may give x and y on separate lines, followed by a check.
    n = 2 if mid in {"Q031", "Q034", "Q036", "Q059", "Q060"} else 1
    if re.search(r"验算|检验|代回|成立|符合|核对|取x", lines[-1]):
        n += 1
    return "\n".join(lines[-n:])


def eval_time(raw):
    from datetime import datetime, timedelta, timezone

    cn = timezone(timedelta(hours=8))
    if str(raw).isdigit():
        return datetime.fromtimestamp(int(raw) / 1000, cn)
    return datetime.fromisoformat(raw).astimezone(cn)


def score_parts(values):
    if not values or any(v not in {"0", "1"} for v in values):
        return None, []
    parts = list(map(int, values))
    return sum(parts), parts


def _read_sheet(blob):
    import xml.etree.ElementTree as et
    from zipfile import ZipFile

    # Read only the two fixed tables, without evaluating formulas or external links.
    with ZipFile(io.BytesIO(blob)) as book:
        if sum(m.file_size for m in book.infolist()) > 16_000_000:
            raise AdaptError("oversized exam workbook")

        def xml(name):
            return et.fromstring(book.read(name))

        shared = (
            ["".join(t.itertext()) for t in xml("xl/sharedStrings.xml")]
            if "xl/sharedStrings.xml" in book.namelist()
            else []
        )
        rels = {r.get("Id"): r.get("Target") for r in xml("xl/_rels/workbook.xml.rels")}
        result = {}
        for tab in xml("xl/workbook.xml").findall(".//{*}sheet"):
            rid = next(v for k, v in tab.attrib.items() if k.endswith("}id"))
            path = rels[rid]
            if path.startswith("/"):
                path = path[1:]
            else:
                path = "xl/" + path
            records = []
            for row in xml(path).findall(".//{*}row"):
                cells = {}
                for c in row.findall("{*}c"):
                    col = re.sub(r"\d+", "", c.get("r"))
                    val = c.findtext("{*}v", "")
                    if c.get("t") == "s":
                        val = shared[int(val)]
                    elif c.get("t") == "inlineStr":
                        val = "".join(c.itertext())
                    cells[col] = val
                records.append(cells)
            header, *values = records
            result[tab.get("name")] = [
                {v: row.get(k, "") for k, v in header.items()} for row in values
            ]
        return result


def _unique(items, key):
    indexed = {item[key]: item for item in items}
    if len(indexed) != len(items) or "" in indexed:
        raise AdaptError("non-unique evaluation lookup")
    return indexed


def _decode(blob):
    try:
        return blob.decode("utf-8-sig")
    except UnicodeDecodeError:
        return blob.decode("gb18030")


def read_exports(archive):
    from zipfile import ZipFile

    with ZipFile(archive) as z:
        if (
            len(z.namelist()) != len(set(z.namelist()))
            or sum(x.file_size for x in z.infolist()) > 32_000_000
        ):
            raise AdaptError("invalid archive size or duplicate paths")
        prefix = "独立评测数据/"
        base = prefix + "模拟学情数据/"
        source = base + "原始作答数据/"

        def table(name):
            return list(
                csv.DictReader(io.StringIO(_decode(z.read(name + ".csv")), newline=""), strict=True)
            )

        def lines(name):
            import json

            return [json.loads(s) for s in _decode(z.read(name)).splitlines() if s.strip()]

        headers = [
            next(csv.reader(io.StringIO(_decode(z.read(prefix + name + "_模板.csv")), newline="")))
            for name in ("作答记录表", "诊断结果表")
        ]
        tables = {
            k: table(base + k)
            for k in ("课程要求", "题目与材料", "模拟学生", "测验节点", "试卷结构")
        }
        exams = []
        for node, term in (("N01", "上"), ("N02", "下")):
            folder = node + "_" + term + "学期期末测验/"
            path = source + folder
            ocr = lines(path + "主观题识别文本.jsonl")
            groups = []
            for cls in ("GC01", "GC02"):
                original = cls + "_阅卷导出"
                revised = original + "_复核后.xlsx"
                old = None
                if path + revised in z.namelist():
                    old = _read_sheet(z.read(path + original + ".xlsx"))
                    sheets = _read_sheet(z.read(path + revised))
                    filename = revised
                elif path + original + ".xlsx" in z.namelist():
                    filename = original + ".xlsx"
                    sheets = _read_sheet(z.read(path + filename))
                else:
                    sheets = {}
                    for name in ("小题得分", "作答内容"):
                        raw = table(path + cls + "_" + name)
                        sheets[name] = [
                            {
                                re.sub(
                                    r"^(\d+)_(\d+)$", r"\1(\2)", k.replace("准考证号", "考号")
                                ): v
                                for k, v in row.items()
                            }
                            for row in raw
                        ]
                    filename = cls + "_小题得分.csv"
                groups.append((cls, folder + filename, sheets, old))
            exams.append((node, folder, groups, ocr))
        autumn = "日常练习/练习平台导出_2025秋季学期.csv"
        spring = "日常练习/练习平台导出_2026春季学期.jsonl"
        practice = []
        for node, name, items, fields in (
            (
                "H1",
                autumn,
                table(source + autumn[:-4]),
                "提交编号 账号 平台题号 提交时间 作答内容 判定 教师评分 过程文本 作业名称",
            ),
            (
                "H2",
                spring,
                lines(source + spring),
                "submit_id user item ts answer judge teacher_score process task",
            ),
        ):
            practice.append((node, name, [tuple(r[k] for k in fields.split()) for r in items]))
        return headers, tables, exams, practice


def prepare_exports(archive):
    return _prepare_exports(*read_exports(archive))


def rostered_exports(archive):
    """Keep the current class separately from each event's historical class."""
    source = read_exports(archive)
    roster = _unique(source[1]["模拟学生"], "学生编号")
    return {sid: r["模拟班级编号"] for sid, r in roster.items()}, _prepare_exports(*source)


def _prepare_exports(headers, tables, exams, practice):
    from collections import Counter, defaultdict

    roster = tables["模拟学生"]
    topics = _unique(tables["课程要求"], "指标编号")
    materials = {r["材料编号"]: material(r) for r in tables["题目与材料"]}
    platform = _unique([r for r in tables["题目与材料"] if r["平台题号"]], "平台题号")
    accounts = _unique(roster, "练习平台账号")
    nodes = _unique(tables["测验节点"], "节点编号")
    stats = Counter(students=len(roster))
    structures = defaultdict(list)
    for q in tables["试卷结构"]:
        structures[q["节点编号"], q["卷别"]].append(q)
    for (node, _), form in structures.items():
        if {r["材料编号"] for r in form} != set(ids(nodes[node]["可用题目编号"])):
            raise AdaptError("paper content mismatch")
    events = []
    classes = {}

    def add(sid, node, mid, score, parts, ans, work, src, notes, at, blocked=False):
        eid = "-".join([sid, node, mid])
        mat = materials[mid]
        maximum = mat["max_score"]
        if score is not None and not 0 <= score <= maximum:
            raise AdaptError("invalid score")
        if mid not in ids(nodes[node]["可用题目编号"]):
            raise AdaptError("out-of-scope material")
        marks = [
            dict(point_id=p["point_id"], score=v)
            for p, v in zip(mat["rubric"], parts, strict=False)
        ]
        if parts and (len(parts) != len(mat["rubric"]) or sum(parts) != score):
            raise AdaptError("invalid score sum")
        flags = ["missing_answer"] if blocked else []
        if (
            maximum == 1
            and score is not None
            and not blocked
            and (eval_answer(ans, mid) == eval_answer(mat["answer"], mid)) != bool(score)
        ):
            stats["objective_conflicts"] += 1
            notes.append("判分与答案核对不符，保留原分，暂不归因")
            flags.append("answer_review")
        row = [
            eid,
            sid,
            classes[sid, node[-1]],
            node,
            mid,
            "计入" if score is not None else "不计入",
            score if score is not None else "",
            maximum,
            ans,
            work,
            "；".join(v["point_id"] + "=" + str(v["score"]) for v in marks),
            src,
            "；".join(notes),
        ]
        stats[node + "_total"] += 1
        if score is not None:
            stats[node + "_included"] += 1
            stats[node + "_points"] += score
            stats[node + "_possible"] += maximum
        if node.startswith("N") and work:
            row[8] = scan_excerpt(work, mid)
        clean_lines = eval_lines(work)
        events.append(
            dict(
                record_id=eid,
                student_id=sid,
                material_id=mid,
                node_id=node,
                score=score,
                max_score=maximum,
                flags=flags,
                point_scores=marks,
                process_lines=clean_lines,
                answer_normalized=eval_answer(ans, mid),
                submitted_at=at,
                output=row,
                absent="缺考" in notes,
                total_only=maximum > 1 and node.startswith("H"),
            )
        )

    for node, folder, groups, ocr in exams:
        by_exam = _unique(roster, node + "考号")
        scans = {(str(r["考号"]), r["卷别"], str(r["题号"])): r for r in ocr}
        if len(scans) != len(ocr):
            raise AdaptError("duplicate OCR")
        used = set()
        for cls, file, sheets, old in groups:
            scores = _unique(sheets["小题得分"], "考号")
            answers = _unique(sheets["作答内容"], "考号")
            if set(scores) != set(answers) or used.intersection(scores):
                raise AdaptError("exam keys mismatch")
            used.update(scores)
            if old:
                original = _unique(old["小题得分"], "考号")
                if original.keys() != scores.keys():
                    raise AdaptError("revision roster changed")
                stats["revised_scores"] += sum(
                    v != original[c][k]
                    for c, r in scores.items()
                    for k, v in r.items()
                    if k[0].isdigit()
                )
            for code, r in scores.items():
                sid = by_exam[code]["学生编号"]
                if r["班级"] != cls:
                    raise AdaptError("unexpected exam class")
                classes[sid, node[-1]] = cls
                absent = r["总分"] == "缺考"
                stats["absences"] += int(absent)
                # Absent students have no form. A/B have the same material set.
                form = structures[node, "A" if absent else r["卷别"]]
                if not form:
                    raise AdaptError("unknown exam form")
                columns = [k for item in form for k in ids(item["得分列"])]
                mismatch = not absent and sum(int(r[k]) for k in columns) != int(r["总分"])
                stats["total_mismatches"] += int(mismatch)
                for item in form:
                    mid = item["材料编号"]
                    num = item["卷内题号"]
                    if [p["point_id"] for p in materials[mid]["rubric"]] != ids(item["评分点"]):
                        raise AdaptError("paper point mismatch")
                    src = file
                    notes = ["以复核后导出为准"] if old else []
                    ans = work = ""
                    blocked = False
                    if absent:
                        score, parts = None, []
                        notes.append("缺考")
                        blocked = True
                    else:
                        notes.append(r["卷别"] + "卷第" + num + "题")
                        score, parts = score_parts([r[k] for k in ids(item["得分列"])])
                        if score is None:
                            stats["invalid_points"] += 1
                            notes.append("分值越界或缺失，隔离本题")
                        elif mismatch:
                            notes.append("总分不符，保留合法分项")
                        if item["题型"] == "解答题":
                            scan = scans.pop((code, r["卷别"], num))
                            src += "；" + folder + "主观题识别文本.jsonl"
                            status = scan["识别状态"]
                            if status == "成功":
                                work = scan["识别文本"]
                                if not work.strip():
                                    raise AdaptError("missing scan text")
                                # The scan is a process, not a separately submitted final answer.
                                notes.append("作答摘录识别末段，过程保留原文")
                            else:
                                stats[status] += 1
                                blocked = True
                                notes.append(status + "，仅保留原分")
                        else:
                            if file.endswith(".csv"):
                                src += "；" + folder + cls + "_作答内容.csv"
                            ans = answers[code][num]
                            if not ans.strip():
                                stats["blank"] += 1
                                notes.append("空白，保留原分")
                                blocked = True
                    add(
                        sid,
                        node,
                        mid,
                        score,
                        parts,
                        ans,
                        work,
                        src,
                        notes,
                        nodes[node]["模拟日期"] + f"T00:00:{int(num):02}",
                        blocked,
                    )
        if scans or used != set(by_exam):
            raise AdaptError("unlinked exam or scan")
    stats["transfers"] = sum(
        classes[s["学生编号"], "1"] != classes[s["学生编号"], "2"] for s in roster
    )
    for node, file, rr in practice:
        stats["practice_raw"] += len(rr)
        unique = {}
        buckets = defaultdict(list)
        start, end = nodes[node]["模拟日期"].split("—")
        for r in rr:
            code, user, item, ts, *_ = r
            if code in unique:
                if unique[code] != r:
                    raise AdaptError("conflicting submission")
                stats["duplicates"] += 1
                continue
            unique[code] = r
            if user not in accounts or item not in platform:
                stats["unmapped"] += 1
                continue
            stamp = eval_time(ts)
            if not start <= stamp.date().isoformat() <= end:
                raise AdaptError("date out of range")
            sid = accounts[user]["学生编号"]
            mid = platform[item]["材料编号"]
            buckets[sid, mid].append((stamp, code, r))
        for (sid, mid), bucket in buckets.items():
            at, _, record = min(bucket)
            _, _, _, _, ans, judge, teacher, work, _ = record
            ans, work = str(ans or ""), str(work or "")
            notes = []
            if len(bucket) > 1:
                stats["retries"] += len(bucket) - 1
                notes.append(f"共提交{len(bucket)}次，按北京时间取首次")
            mat = materials[mid]
            if mat["max_score"] == 1:
                if judge in (None, ""):
                    score = int(eval_answer(ans, mid) == eval_answer(mat["answer"], mid))
                    notes.append("平台未判定，按规范化参考答案判定")
                    stats["auto_marked"] += 1
                    stats["auto_correct"] += score
                elif judge in ("正确", "错误", True, False):
                    score = int(judge in (True, "正确"))
                else:
                    raise AdaptError("unknown judge")
                parts = [score]
            else:
                score = int(teacher) if teacher not in ("", None) else None
                parts = []
                if score is None:
                    stats["unmarked"] += 1
                    notes.append("教师未评分")
                else:
                    notes.append("仅有教师总分，不拆分评分点")
            add(
                sid,
                node,
                mid,
                score,
                parts,
                ans,
                work,
                file,
                notes,
                at.isoformat(),
                not (ans.strip() or work.strip()),
            )
    return headers, materials, topics, events, stats
