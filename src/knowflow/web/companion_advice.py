"""Generate private study advice from authenticated, aggregated evidence only."""

import json
import re
from collections import Counter, defaultdict

from jsonschema import ValidationError, validate

from knowflow.contracts import repo_root
from knowflow.diagnosis.finals.skills import SKILLS
from knowflow.io.finals import records
from knowflow.llm.audit import validate_answer
from knowflow.llm.client import LLMError
from knowflow.llm.contract import MUST_NOT_INFER, forbidden_text
from knowflow.llm.guard import parse_json
from knowflow.llm.summary import summary_errors
from knowflow.web.companion import CATALOG, model_client
from knowflow.web.star_progress import star_diagnosis

THEMES = {
    "T00": "有理数的运算",
    "T01": "代数式与整式运算",
    "T02": "方程与方程组",
    "T03": "不等式与不等式组",
}
# Same operation-to-planet mapping as star-growth.mjs. Each operation has its own evidence.
OPERATIONS = {
    1: "model unit",
    4: "like combine",
    5: "bracket distribute",
    6: "copy",
    7: "explain",
    10: "transfer denominator check",
    12: "back check_system",
    13: "substitute",
    14: "eliminate",
    15: "system check_model",
    17: "flip positive negate",
    19: "numberline",
    20: "join endpoint",
    21: "constraint meaning",
    22: "addition",
    23: "minus",
    25: "product",
    26: "quotient",
    27: "power",
    28: "precedence",
}
TOPIC = {skill: f"C-{n:03}" for n, group in OPERATIONS.items() for skill in group.split()}
QUIZ = {"retry": "仍在尝试", "hint": "看过提示", "pass": "独立答对", "assisted": "帮助后答对"}
NEEDS = (
    ("听不懂|不懂|没听懂|没明白|简单点|通俗", "需要更简单的解释"),
    ("例子|举例|举个例", "想看例子"),
    ("为什么|原理|为啥|原因", "想弄清原理"),
    ("怎么做|怎么解|步骤|过程", "询问步骤"),
    ("练习|再练|自测", "想再练习"),
)


def memory_digest(book):
    # Never copy a free-text field into the outgoing request, even for a saved AI turn.
    groups = {}
    for event in book["events"]:
        topic = event["topic"]
        if topic not in CATALOG:
            continue
        item = groups.pop(topic, None) or dict(
            topic=topic,
            questions=0,
            followups=0,
            lastQuiz="无",
            independent=0,
            assisted=0,
            hints=0,
            retries=0,
            selfReported=False,
            lastNeed="无",
            active=False,
            lastAdviceSkill=None,
        )
        kind = event["kind"]
        if kind in QUIZ:
            item["lastQuiz"] = QUIZ[kind]
            item["independent"] += int(kind == "pass")
            item["assisted"] += int(kind == "assisted")
            item["hints"] += int(kind == "hint")
            item["retries"] += int(kind == "retry")
        elif kind == "done":
            item["selfReported"] = True
        elif kind in ("ask", "diverge", "alternate", "retake"):
            if event.get("adviceSource"):
                skill = event.get("skill")
                item["lastAdviceSkill"] = skill if TOPIC.get(skill) == topic else None
            item["questions"] += 1
            item["followups"] += int(bool(event["parent"]))
            for pattern, need in NEEDS:
                if re.search(pattern, event["question"]):
                    item["lastNeed"] = need
                    break
        item["active"] |= event["id"] == book["active"]
        groups[topic] = item
    return list(reversed(groups.values()))


def theme_profile(data, sid):
    themes = {
        m["material_id"]: m["indicator_ids"][0][:3] for m in data["materials"] if m["indicator_ids"]
    }
    totals = defaultdict(Counter)
    for row in records(data, stage="formal", view="included", student_id=sid):
        theme = themes.get(row["material_id"])
        if theme in THEMES and row["max_score"]:
            totals[theme].update(earned=row["score"], possible=row["max_score"], count=1)
    return [
        dict(
            theme=THEMES[k],
            attempts=v["count"],
            percent=round(100 * v["earned"] / v["possible"], 1),
        )
        for k, v in sorted(totals.items())
    ]


def operation_profile(history):
    result = []
    for skill, step in history["formal"].items():
        if skill not in TOPIC or step["root"] != SKILLS[skill].root:
            continue
        first = history["first"].get(skill, {})
        earlier = set(first.get("ids", []))
        all_ids = set(step["ids"])
        errors = {p["record"] for p in step["paths"]}
        recent = all_ids - earlier
        result.append(
            dict(
                topic=TOPIC[skill],
                skill=skill,
                operation=SKILLS[skill].label,
                status=step["category"],
                early=dict(observed=len(earlier), errors=len(errors & earlier)),
                recent=dict(observed=len(recent), errors=len(errors & recent)),
            )
        )
    return result


def advice_summary(data, sid, book, request):
    history = star_diagnosis(data, sid)["history"]
    operations = operation_profile(history)
    memory = memory_digest(book)
    focus = request.get("focus")
    if focus is not None and (not isinstance(focus, str) or focus not in CATALOG):
        raise ValueError("无效的建议范围")
    candidates = {item["topic"] for item in operations + memory}
    if focus:
        candidates.add(focus)
    topics = {k: title for k, title in CATALOG.items() if not candidates or k in candidates}
    facts = dict(
        goal=request.get("goal"),
        focus=focus,
        time=request.get("time", "未指定"),
        minutes=request.get("minutes"),
        preference=request.get("preference", "未指定"),
        style=book["style"],
        rethink=request.get("rethink", False),
        topics=topics,
        themes=theme_profile(data, sid),
        operations=operations,
        memory=memory,
    )
    numbers = {0, 1}
    if type(facts["minutes"]) is int:
        numbers.add(facts["minutes"])
    for op in operations:
        for phase in ("early", "recent"):
            numbers.update(op[phase].values())
    for row in memory + facts["themes"]:
        numbers.update(v for v in row.values() if type(v) in (int, float))
    summary = dict(
        summary_id="study-advice",
        scope="student",
        ref_id="advice",
        locale="zh-CN",
        audience="student",
        facts=facts,
        constraints=dict(
            must_not_infer=list(MUST_NOT_INFER),
            allowed_numbers=sorted(numbers),
            allowed_ids=[*topics, *(op["skill"] for op in operations)],
        ),
    )
    if summary_errors(summary):
        raise ValueError("学习摘要未通过校验")
    return summary


PROMPT = """你是七年级学生的数学学伴。你负责决定这一次先学什么、怎么学、如何自己检查。
只使用给出的匿名学习摘要。先理解 goal、时间条件 time、可用分钟数 minutes 和本次要求 preference。
若明确了时长，练习量要能在这段时间内完成。focus 非空时围绕该知识点回答，
为空时比较有关的测验变化和学习记忆，自主选最值得现在做的一件事。不要逐条复述数据。
摘要中的各项没有优先级，顺序不代表推荐顺序。若问推荐理由，结合当前话题和上次建议的步骤
lastAdviceSkill 解释它有什么用。若问复习计划，说明先后安排和什么时候可以往下学。
themes 是正式得分率和份数，不是掌握度。operations 的 early 和 recent 是前后两次测验，
observed 是能判断这一步的次数，errors 是其中出错的次数。operation 只是可能的错误类型，
须结合 status 和 errors 判断，零次观察不能当作表现差。已改正的步骤宜迁移应用，不要反复补课。
memory 按最近使用排序，active 是当前话题。lastNeed 是曾经希望获得的帮助，lastQuiz 是自测，
independent 是未点提示答对次数，assisted 是提示或重试后答对次数，可能重复作答同一题。
selfReported 只代表曾自述弄懂。提问多可能是好奇，不能推断能力。根据这些线索调整讲法、
是否提供提示、怎样复习。有自测进步时可让学生尝试独立应用。没有记录时只提探索性练习。
第一句直接回应目标。用学生能理解的话说明一个具体依据，再给能立即做的动作和自检方法。
可以用简单的生活例子或字母式，不加摘要之外的数字。不要编造经历、错误次数、题号或排名，不报分数、统计数字和内部标签。
语气按 style，rethink 为真时换角度。不要复制教材或套用固定开场，不给现有试题答案。
只输出 JSON 对象，kind 为 student_summary，ref_id 为 advice，cited_ids 先写一个 topics 中的键，
如引用相应正式步骤再写其 skill 键，否则只有知识点键。text 为直接给学生看的中文建议，
分两三小段，建议 100 至 220 字。不要在正文里出现编号、链接、Markdown 或字段名。"""


def checked_advice(raw, summary, key):
    response = parse_json(raw)
    schema = json.loads((repo_root() / "schemas/llm/llm_response.schema.json").read_bytes())
    validate(response, schema)
    facts = summary["facts"]
    ids = response["cited_ids"]
    if (
        set(response) != {"kind", "ref_id", "cited_ids", "text"}
        or response["kind"] != "student_summary"
        or response["ref_id"] != "advice"
        or len(ids) not in (1, 2)
        or ids[0] not in facts["topics"]
        or (facts["focus"] and ids[0] != facts["focus"])
    ):
        raise ValueError("无效的建议引用")
    topic = ids[0]
    skill = ids[1] if len(ids) == 2 else None
    steps = [s for s in facts["operations"] if s["topic"] == topic]
    if skill and not any(s["skill"] == skill for s in steps):
        raise ValueError("建议引用了无关步骤")
    text = response["text"].strip()
    if (
        not 16 <= len(text) <= 600
        or key in text
        or re.search(
            r"https?://|www\.|sk-[\w-]+|Bearer\s+|api[_ -]?key|(?:FR|Q|C-|F)\d+|"
            r"排名|全班|百分之|[%％]|完全掌握|肯定不会|一定不会|根本不会",
            text,
            re.I,
        )
        or validate_answer(
            text,
            set(summary["constraints"]["allowed_numbers"]),
            set(),
            names=tuple(CATALOG.values()),
        )
    ):
        raise ValueError("建议内容未通过校验")
    memory = next((m for m in facts["memory"] if m["topic"] == topic), {})
    if not memory.get("hints") and re.search(
        r"(?:上次|之前|曾经|你看过).{0,10}(?:看过|用过|看了|靠了|借助了)提示", text
    ):
        raise ValueError("没有查看提示的记录")
    if not memory.get("independent") and re.search(
        r"(上次|之前|已经|曾经).{0,6}独立(答对|做对)", text
    ):
        raise ValueError("没有独立答对的记录")
    if not memory and re.search(
        r"(?:上次|之前|曾经|你已经).{0,12}(?:自测|独立答对|追问过|说过|重试过)", text
    ):
        raise ValueError("没有对应的学习记录")
    selected = [s for s in steps if not skill or s["skill"] == skill]
    if not any(s["status"] in ("持续存在", "待核实", "偶发") for s in selected):
        if re.search("反复出错|一直出错|持续出错|你的弱项|你的薄弱|你还没掌握|你总是", text):
            raise ValueError("建议与正式诊断冲突")
    return dict(answer=text, topic=topic, skill=skill)


def advise(data, journal, account, payload):
    if payload.get("viewer") != account.student_id:
        return {"error": "请刷新登录状态"}, 403
    book, _ = journal.handle(account)
    if payload.get("revision") != book["revision"]:
        return {"error": "另一页面已更新学习记录，请刷新后重试。"}, 409
    client = model_client(payload, advice=True)
    summary = advice_summary(data, account.student_id, book, payload)
    request = json.dumps(summary, ensure_ascii=False, separators=(",", ":"))
    prompt = PROMPT + "\n" + forbidden_text()
    for attempt in range(2):
        try:
            raw = client.complete(prompt, request)
            return checked_advice(raw, summary, payload["key"]), 200
        except LLMError as exc:
            if attempt or not exc.retryable:
                return {"error": "模型调用失败", "reason": exc.kind}, 502
        except (OSError, ValueError, TypeError, ValidationError):
            if attempt:
                return {"error": "建议未通过核验", "reason": "invalid"}, 502
            prompt += (
                "\n上次输出未通过校验。请严格按指定 JSON 输出，核对知识点和步骤，不写具体统计。"
            )
