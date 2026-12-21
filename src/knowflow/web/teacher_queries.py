"""Teacher intents are resolved locally. A model may only prioritize cited facts."""

import json
import re

from jsonschema import ValidationError, validate

from knowflow.contracts import repo_root
from knowflow.diagnosis.finals.skills import SKILLS
from knowflow.llm.audit import validate_answer
from knowflow.llm.client import LLMError
from knowflow.llm.summary import summary_errors

from .companion import CATALOG, model_client, teaching_summary
from .teacher_behavior import behavior

WORDS = {
    "quotient": ("商", "除法", "负数运算"),
    "flip": ("反向", "方向", "不等号", "同除负数", "不等式变号"),
    "bracket": ("去括号", "负号分配"),
    "distribute": ("漏乘", "分配律"),
    "join": ("交集", "公共解集"),
    "combine": ("合并", "系数"),
    "transfer": ("移项",),
    "eliminate": ("加减消元",),
    "substitute": ("代入消元",),
    "numberline": ("数轴",),
}


def pick_facts(p, issues, digest):
    # Strings here are controlled vocabulary only. Do not send free text, scores,
    # record identifiers, user input, student rows or journal content.
    choices = []
    notes = []
    for issue in issues[:6]:
        if issue["skill"] not in SKILLS:
            continue
        choices.append([SKILLS[issue["skill"]].label, issue["category"]])
        notes.append((issue["skill"], issue["explanation"]))
    for t in digest["topics"][:3]:
        c = t["counts"]
        kind = "提示后完成" if c.get("assisted") else "使用提示" if c.get("hint") else "学习互动"
        choices.append([CATALOG[t["topic"]], kind])
        notes.append(("", f"学习行为 · {CATALOG[t['topic']]}有{kind}记录，不能据此判断掌握情况。"))
    if not choices:
        return "", [], False
    if p.get("key"):
        try:
            summary = teaching_summary("C-001", "简明", "method")
            summary["audience"] = "teacher"
            summary["summary_id"] = "teacher"
            summary["facts"]["error_patterns"] = [
                dict(label=" · ".join(choice), count=1, material_ids=[]) for choice in choices
            ]
            ids = [f"IS-000-{n + 1:02}" for n in range(len(notes))]
            summary["constraints"]["allowed_ids"] = ids
            if summary_errors(summary):
                raise ValueError
            raw = model_client(p, advice=True).complete(
                "你是七年级数学教师助手。只用 facts.error_patterns 的 label，其他字段为占位。"
                "每个标签对应 allowed_ids 同位置的引用。首项优先选择实际问题，如有行为记录再引用一项。"
                "给教师一句具体的核查建议，可结合提示或自测行为，但行为不能证明能力，待核不能判错。"
                "不推测身份、动机、强弱或掌握度，不提供分数、次数、数字、编号或链接。"
                '仅输出 JSON {"kind":"student_summary","ref_id":"teacher","cited_ids":["IS-000-01"],"text":"中文核查建议"}。',
                json.dumps(summary, ensure_ascii=False),
            )
            obj = json.loads(raw)
            validate(
                obj, json.loads((repo_root() / "schemas/llm/llm_response.schema.json").read_bytes())
            )
            if (
                set(obj) != {"kind", "ref_id", "cited_ids", "text"}
                or obj["kind"] != "student_summary"
                or obj["ref_id"] != "teacher"
                or not 1 <= len(obj["cited_ids"]) <= 2
            ):
                raise ValueError
            picks = [ids.index(key) for key in obj["cited_ids"]]
            message = obj["text"].strip()
            if (
                not 8 <= len(message) <= 160
                or p["key"] in message
                or re.search(
                    r"[0-9%％]|排名|全班|肯定|完全掌握|能力差|聊天|原话|账号|对话|https?|www\.|密钥",
                    message,
                    re.I,
                )
                or validate_answer(message, set(), set(), names=tuple(CATALOG.values()))
                or (not notes[picks[0]][0] and any(k for k, _ in notes))
            ):
                raise ValueError
            return notes[picks[0]][0], [notes[i][1] for i in picks] + ["建议核查：" + message], True
        except (ValueError, TypeError, KeyError, LLMError, TimeoutError, OSError, ValidationError):
            pass
    return notes[0][0], [notes[0][1]], False


def joint(rows, wrong, correct):
    """A right direction needs positive evidence at the very same scoring point."""
    for row in rows:
        marks = row["observations"]
        for o in marks:
            if o["skill"] != wrong or o["verdict"] != "error":
                continue
            if any(
                v["point_id"] == o["point_id"]
                and v["skill"] == correct
                and v["verdict"] == "correct"
                and v["line"] == o["line"]
                for v in marks
            ):
                return True
    return False


def ask(ws, allowed, p, stage):
    text = p["question"].strip()

    def result(message, ids=(), skill="", action="highlight", ai=False):
        return dict(message=message, ids=list(ids), skill=skill, action=action, ai=ai)

    if re.search("聊天|对话|原话|逐字|说过什么|问了什么|隐私", text):
        return result("只能查看主题与学习行为汇总，不能查看学生对话。")
    names = ws.auth.student_display_names()

    def mentioned(s):
        return re.search(r"(?<![A-Za-z0-9])" + re.escape(s) + r"(?![A-Za-z0-9])", text, re.I)

    named = sorted(s for s in allowed if mentioned(s) or (names.get(s) and names[s] in text))
    if len(named) > 2 or (
        len(named) == 2
        and names.get(named[0])
        and names.get(named[0]) == names.get(named[1])
        and not all(mentioned(s) for s in named)
    ):
        return result("请按编号确认你要查看的学生。", named)
    if len(named) == 2:
        return result("请核对两人在同一测验中的共同题目。", named, action="compare")
    if any(
        token not in {s.upper() for s in allowed}
        for token in re.findall(r"\b[FG]\d+\b", text.upper(), re.ASCII)
    ):
        return result("当前范围无法定位该学生，请检查班级和编号。")
    sid = named[0] if named else p.get("student")
    group = sorted(allowed)
    # Question lookup is scoped like evidence reads, never over all accounts.
    item = re.search(r"(?<![a-z0-9])Q[0-9]{3}(?![a-z0-9])", text, re.I)
    if item and not re.search("同分|近分", text):
        code = item[0].upper()

        def eligible(s):
            rows = [a for a in ws.rows(s, stage) if a["material_id"] == code]
            if "连带" in text:
                return any(a["carried"] for a in rows)
            if "错误" in text or "做错" in text:
                return any(a["direct"] for a in rows)
            return bool(rows)

        ids = [s for s in group if eligible(s)]
        if sid and sid in ids:
            return result(f"{code} · 在分次表现中可回看相关步骤。", [sid], action="student")
        return result(f"{code} · 当前阶段有 {len(ids)} 人符合题目条件。", ids)
    if re.search("同分|近分|分数相近|成绩差不多", text):
        for pair in ws.pairs(group, stage):
            ids = [side["student_id"] for side in pair["sides"]]
            if sid and sid not in ids:
                continue
            if "同分" in text and pair["rate_gap"] != 0:
                continue
            kind = (
                "逐题同分"
                if pair["same_items_and_scores"]
                else "得分率相同"
                if pair["rate_gap"] == 0
                else "得分率相近"
            )
            return result(
                f"{pair['node_id']} · {pair['theme_id']} {kind}，主要操作错误不同。请核对共同题目的步骤。",
                ids,
                action="compare",
            )
        return result("当前范围没有满足条件的同分异因候选。")

    def issues(s):
        return ws.diagnoses(s, stage)

    if re.search("补充|改判|N03|日常练习|H[12]", text, re.I):
        extra = "日常练习" if ws.evaluation else "N03"
        if sid and not re.search("哪些|谁|全班", text):
            return result("请核对补充记录前后的变化。", [sid], action="review_student")

        def labels(s, phase):
            return {i["skill"]: i["category"] for i in ws.diagnoses(s, phase)}

        ids = [s for s in group if labels(s, "formal") != labels(s, "combined")]
        return result(
            f"{len(ids)} 人加入补充记录后判断发生变化。可进入含 {extra} 视图核实。",
            ids,
            action="changes",
        )
    if re.search("提示|行为|自测|重试|探索", text):
        days = p.get("days", 7)
        key = "retry" if "重试" in text else "hint" if "提示" in text else None
        if sid and not re.search("哪些|谁|全班", text):
            digest = behavior(ws.journal, ws.auth, sid, days)
            _, notes, ai = pick_facts(p, [], digest)
            return result(
                "".join(notes) or "暂无可用的本机行为摘要。", [sid], action="student", ai=ai
            )
        ids = []
        for s in group:
            topics = behavior(ws.journal, ws.auth, s, days)["topics"]
            if any(not key or t["counts"].get(key) for t in topics):
                ids.append(s)
        return result(
            f"近 {days} 天有相关本机行为记录的学生共 {len(ids)} 人。缺少记录不代表没有学习。", ids
        )
    if re.search("需要关注|薄弱|最需关注", text) and not sid:
        ids = [s for s in group if any(i["category"] == "持续存在" for i in issues(s))]
        return result(f"有 {len(ids)} 人存在持续的操作错误，建议按具体步骤逐人核查。", ids)
    skill = next((k for k, words in WORDS.items() if any(w in text for w in words)), "")
    if not skill:
        from .companion_advice import TOPIC

        topic = next((k for k, v in CATALOG.items() if v in text), None)
        if topic:
            matches = [
                s
                for s in group
                if any(TOPIC.get(i["skill"]) == topic and i["errors"] for i in issues(s))
            ]
            return result(f"{CATALOG[topic]} · {len(matches)} 人有已定位的直接错误。", matches)
    status = next(
        (k for k in ("持续存在", "偶发", "已改正", "待核实", "无法判断") if k in text), ""
    )
    if "持续" in text:
        status = "持续存在"
    if "相似" in text or "同样" in text:
        if not sid:
            return result("请先选择一名学生。")
        wanted = {i["skill"] for i in issues(sid) if i["errors"] and i["category"] != "已改正"}
        if p.get("skill") in wanted:
            wanted = {p["skill"]}
        ids = [
            s
            for s in group
            if s != sid
            and any(
                i["skill"] in wanted and i["errors"] and i["category"] != "已改正"
                for i in issues(s)
            )
        ]
        return result(f"{len(ids)} 人有相同的未改正操作错误。相同失分不能单独证明原因相同。", ids)
    if sid and not re.search("哪些|谁|全班|多少人", text):
        skill = skill or p.get("skill", "")
        options = [i for i in issues(sid) if not skill or i["skill"] == skill]
        if skill and not options:
            return result(
                "这个操作没有对应问题词条。请按知识点检查观察覆盖。", [sid], action="student"
            )
        if options and re.search("为什么|依据|证据", text):
            key = options[0]["skill"]
            notes = [options[0]["explanation"], options[0]["alternative"]]
            ai = False
        else:
            key, notes, ai = pick_facts(
                p, options, behavior(ws.journal, ws.auth, sid, p.get("days", 7))
            )
            if not notes and options:
                key = options[0]["skill"]
                notes = [options[0]["explanation"]]
        return result(
            "".join(notes) or "当前证据不足，建议先看正式作答。", [sid], key, "student", ai
        )
    if skill == "quotient" and re.search("方向|不等号|反向", text):
        correct = (
            "quotient"
            if re.search("商(?:的符号|的正负|符号)?(?:是|算得|算的|算)?(?:正确|对|没错)", text)
            else "flip"
        )
        wrong = "flip" if correct == "quotient" else "quotient"
        ids = [s for s in group if joint(ws.rows(s, stage), wrong, correct)]
        unknown = sum(
            1
            for s in group
            if s not in ids and any(i["skill"] == wrong and i["errors"] for i in issues(s))
        )
        return result(
            f"{len(ids)} / {len(group)} 人在同一步符合条件。另有 {unknown} 人虽有该错误，但未证实另一操作正确。",
            ids,
            wrong,
        )
    if skill or status:
        ids = [
            s
            for s in group
            if any(
                (not skill or i["skill"] == skill)
                and (i["category"] == status if status else i["errors"] > 0)
                for i in issues(s)
            )
        ]
        label = SKILLS[skill].label if skill else "操作"
        return result(
            f"{label} · {status or '曾有直接错误'}，当前范围 {len(ids)} / {len(group)} 人。",
            ids,
            skill,
        )
    return result("可输入学生编号、同分异因、持续存在、商错但方向正确，或先选学生再问原因。")
