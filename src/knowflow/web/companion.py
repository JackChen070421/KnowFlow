"""Private learning journal. Never read the official dataset or expose model credentials."""

import json
import re
import sqlite3
import time
from contextlib import closing
from pathlib import Path
from uuid import uuid4

from jsonschema import validate

from knowflow.contracts import repo_root
from knowflow.llm.client import LLMError, OpenAICompatClient
from knowflow.llm.contract import MUST_NOT_INFER
from knowflow.llm.settings_store import MODEL_RE, PROVIDERS

STYLES = ("简明", "举例", "提问")
KINDS = {"ask", "alternate", "diverge", "retake", "hint", "retry", "assisted", "pass", "done"}
TOPICS = (
    "用字母表示数量关系",
    "代入求值",
    "项、系数与次数",
    "识别与合并同类项",
    "去括号",
    "整式加减",
    "用整式解释规律",
    "方程与方程的解",
    "等式的基本性质",
    "解一元一次方程",
    "一元一次方程建模",
    "方程组的解",
    "代入消元",
    "加减消元",
    "二元一次方程组建模",
    "不等式的解与解集",
    "不等式的基本性质",
    "解一元一次不等式",
    "用数轴表示解集",
    "不等式组的公共解集",
    "用不等式表示实际限制",
    "有理数的加法",
    "有理数的减法",
    "加减混合运算",
    "乘法与分配律",
    "有理数的除法",
    "有理数的乘方",
    "有理数混合运算",
)
CATALOG = {f"C-{i:03}": title for i, title in enumerate(TOPICS, 1)}
PRESETS = {k: v for k, v in PROVIDERS.items() if k in ("deepseek", "qwen", "openai")}
INTENTS = {
    "plan": "给出一个针对本知识点的练习步骤和检验方法",
    "why": "解释原理",
    "example": "另举一例",
    "explain": "解释概念",
    "method": "讲解操作顺序",
}


HINTS = {
    "identify": "先示范遮住系数比较字母和指数，给一对同类项和一对反例",
    "combine": "用几个相同的量相加说明为什么只加系数，保留字母和指数",
    "positive": "用正数乘除的例子说明大小顺序为什么保持不变",
    "sign": "重点解释正负号如何判断",
    "flip": "重点解释乘除负数为何要改变不等号方向",
    "mistake": "演示一个常见错误和它的修正",
    "compare": "对照两种概念的联系和区别",
    "check": "演示如何检验结果",
    "steps": "分步推导并解释每步依据",
    "simple": "用日常比喻重新讲解",
}


def teaching_summary(
    topic, style, intent, parent_topic=None, bridge=None, hint=None, retake=False
):
    # A synthetic request, built solely from closed vocabulary. No student data.
    summary = dict(
        summary_id="topic",
        scope="issue",
        ref_id="IS-000-01",
        locale="zh-CN",
        audience="student",
        facts=dict(
            dataset_id="math-concept",
            observed_records=0,
            correct=0,
            wrong=0,
            not_attempted=0,
            mastery=None,
            confidence="low",
            evidence_count=0,
            status="unobserved",
            evidence_action=None,
            coverage_ratio=0,
            error_patterns=[
                dict(
                    label=f"{CATALOG[topic]} · {INTENTS[intent]} · {style}",
                    count=1,
                    material_ids=[],
                )
            ],
        ),
        constraints=dict(
            must_not_infer=list(MUST_NOT_INFER), allowed_numbers=[0, 1], allowed_ids=["IS-000-01"]
        ),
    )
    if parent_topic and parent_topic != topic:
        if not isinstance(parent_topic, str) or parent_topic not in CATALOG:
            raise ValueError("无效的上一步知识点")
        summary["facts"]["error_patterns"][0]["label"] += (
            f"。本次要解释它与{CATALOG[parent_topic]}的关系，用同一道例题说明"
        )
    pattern = summary["facts"]["error_patterns"][0]
    if bridge is not None:
        if not isinstance(bridge, str) or bridge not in CATALOG:
            raise ValueError("无效的关联知识点")
        if bridge != topic:
            pattern["label"] += f"。可用{CATALOG[bridge]}作类比，若不能简化讲解就省略"
    if hint is not None:
        if not isinstance(hint, str) or hint not in HINTS:
            raise ValueError("无效的讲解侧重")
        pattern["label"] += "。" + HINTS[hint]
    if retake is True:
        pattern["label"] += "。换一种思路，用新的具体算例说明"
    validate(
        summary, json.loads((repo_root() / "schemas/llm/llm_summary.schema.json").read_bytes())
    )
    return summary


def model_client(p, *, advice=False):
    provider, model, key = (p.get(k) for k in ("provider", "model", "key"))
    if (
        not all(isinstance(v, str) for v in (provider, model, key))
        or provider not in PRESETS
        or not MODEL_RE.fullmatch(model)
        or not re.fullmatch(r"[!-~]{1,256}", key)
    ):
        raise ValueError("请检查厂商、模型、Key 和知识点")
    return OpenAICompatClient(
        provider=provider,
        base_url=PRESETS[provider]["base_url"],
        model=model,
        api_key=key,
        temperature=0.3,
        timeout=25 if advice else 15,
        max_tokens=800 if advice else 420,
        json_mode=advice,
    )


def explain(p):
    topic, style, intent = (p.get(k) for k in ("topic", "style", "intent"))
    if (
        not all(isinstance(v, str) for v in (topic, style, intent))
        or topic not in CATALOG or style not in STYLES or intent not in INTENTS
    ):
        raise ValueError("请检查知识点、风格和意图")
    client = model_client(p)
    key = p["key"]
    msg = json.dumps(
        teaching_summary(
            topic, style, intent, p.get("parentTopic"), p.get("bridgeTopic"),
            p.get("focusHint"), p.get("retake", False),
        ),
        ensure_ascii=False,
    )
    try:
        result = client.complete(
            "你在和一名七年级学生单独对话。教学任务只看 error_patterns 的 label，"
            "其他字段是占位符，不得引用。第一句就回答问题，不复述标签或寒暄。"
            "问原因时解释为什么这一步成立；问做法时用同一个小例子分步算到结果；"
            "要求换例时更换情境和数字；提问风格只问一个能动手回答的小问题并给一点提示。"
            "用学生看得见的数量、动作或数轴来说明抽象词，算式旁要讲清每一步。"
            "例如讲合并同类项时可以说，3 个 x 加 2 个 x，一共是 5 个 x，"
            "所以 3x + 2x = 5x。只在相关时用这个例子。"
            "不堆砌概念，不强行引入其他章节，不猜学生的成绩、掌握情况或错因，"
            "不列教材页码、链接或身份信息。纯文本，使用常用数学符号，最多三小段、180字。",
            msg,
        )
    except (LLMError, OSError, ValueError):
        result = ""
    if (
        not isinstance(result, str)
        or not result.strip()
        or key in result
        or re.search(r"https?://|sk-[\w-]{10,}", result)
    ):
        return {"error": "模型没有返回可用讲解，已使用本机内容。"}, 502
    return {"answer": result.strip()[:600]}, 200


def _text(p, field, limit):
    value = p.get(field)
    if not isinstance(value, str) or not 0 < len(value.strip()) <= limit:
        raise ValueError("内容为空或过长")
    if re.search(r"sk-[\w-]{10,}|Bearer\s+\S+|api[_ -]?key\s*[:=]", value, re.I):
        raise ValueError("请勿在对话中填写密钥")
    return value.strip()


class Journal:
    def __init__(self, path: Path):
        self.path = path

    @staticmethod
    def _path(db, owner, active):
        return dict(db.execute("""
            WITH RECURSIVE path(id,parent) AS (
                SELECT id,parent FROM events WHERE owner=? AND id=?
                UNION
                SELECT e.id,e.parent FROM events e JOIN path p ON e.id=p.parent WHERE e.owner=?
            ) SELECT id,parent FROM path
        """, (owner, active, owner)))

    def handle(self, account, p=None):
        if p is not None and p.get("viewer") != account.student_id:
            return {"error": "登录账号已变化，请刷新页面"}, 403
        op = p.get("op") if p is not None else "read"
        if op == "explain":
            return explain(p)
        owner = json.dumps([account.username, account.student_id])
        self.path.parent.mkdir(exist_ok=True, parents=True)
        with closing(sqlite3.connect(self.path)) as db, db:
            db.row_factory = sqlite3.Row
            db.execute(
                "CREATE TABLE IF NOT EXISTS books(owner TEXT PRIMARY KEY, revision TEXT, active TEXT, style TEXT)"
            )
            db.execute("""CREATE TABLE IF NOT EXISTS events(
                owner TEXT, id TEXT PRIMARY KEY, parent TEXT, topic TEXT, kind TEXT,
                question TEXT, answer TEXT, at INTEGER)""")
            db.execute("CREATE INDEX IF NOT EXISTS events_owner ON events(owner)")
            db.execute("""CREATE TABLE IF NOT EXISTS closed_cards(
                owner TEXT, id TEXT, PRIMARY KEY(owner,id))""")
            db.execute("""CREATE TABLE IF NOT EXISTS advice_origins(
                owner TEXT, id TEXT PRIMARY KEY, source TEXT, skill TEXT)""")
            db.execute("BEGIN IMMEDIATE" if p is not None else "BEGIN")
            row = db.execute(
                "SELECT revision,active,style FROM books WHERE owner=?", (owner,)
            ).fetchone()
            revision, active, style = row or ("", "", "简明")
            if p is not None:
                if p.get("revision") != revision:
                    return {"error": "另一页面已更新学习记录，请刷新后重试。"}, 409
                if op in ("append", "focus", "close"):
                    parent = p.get("parent")
                    if not isinstance(parent, str) or (
                        parent
                        and not db.execute(
                            "SELECT 1 FROM events WHERE owner=? AND id=?", (owner, parent)
                        ).fetchone()
                    ):
                        raise ValueError("无效的分支")
                    # Closing is a view operation. Keep the journal and its provenance intact.
                    if op == "close":
                        if not parent:
                            raise ValueError("无效的分支")
                        db.execute("INSERT OR IGNORE INTO closed_cards VALUES (?,?)", (owner, parent))
                        ancestors = self._path(db, owner, active)
                        if parent in ancestors:
                            active = ancestors[parent]
                    else:
                        active = parent
                        db.executemany(
                            "DELETE FROM closed_cards WHERE owner=? AND id=?",
                            [(owner, key) for key in self._path(db, owner, parent)],
                        )
                    if op == "append":
                        topic = _text(p, "topic", 5)
                        kind = _text(p, "kind", 12)
                        if topic not in CATALOG or kind not in KINDS:
                            raise ValueError("无效的学习操作")
                        active = uuid4().hex
                        db.execute(
                            "INSERT INTO events VALUES (?,?,?,?,?,?,?,?)",
                            (
                                owner,
                                active,
                                parent,
                                topic,
                                kind,
                                _text(p, "question", 400),
                                _text(p, "answer", 1600),
                                int(time.time()),
                            ),
                        )
                        if p.get("adviceSource") is not None:
                            from knowflow.web.companion_advice import TOPIC

                            source, skill = p["adviceSource"], p.get("skill")
                            if source not in ("ai", "local", "fallback") or (
                                skill is not None and (
                                    not isinstance(skill, str) or TOPIC.get(skill) != topic
                                )
                            ):
                                raise ValueError("建议来源无效")
                            db.execute(
                                "INSERT INTO advice_origins VALUES (?,?,?,?)",
                                (owner, active, source, skill),
                            )
                elif op == "style" and p.get("style") in STYLES:
                    style = p["style"]
                elif op == "clear":
                    db.execute("DELETE FROM advice_origins WHERE owner=?", (owner,))
                    db.execute("DELETE FROM closed_cards WHERE owner=?", (owner,))
                    db.execute("DELETE FROM events WHERE owner=?", (owner,))
                    active, style = "", STYLES[0]
                else:
                    raise ValueError("无效的操作")
                revision = uuid4().hex
                db.execute(
                    "INSERT OR REPLACE INTO books VALUES (?,?,?,?)",
                    (owner, revision, active, style),
                )
            events = [
                dict(r)
                for r in db.execute(
                    "SELECT id,parent,topic,kind,question,answer,at FROM events WHERE owner=? ORDER BY rowid",
                    (owner,),
                )
            ]
            origins = {
                r["id"]: dict(adviceSource=r["source"], skill=r["skill"])
                for r in db.execute(
                    "SELECT id,source,skill FROM advice_origins WHERE owner=?", (owner,)
                )
            }
            for event in events:
                event.update(origins.get(event["id"], {}))
            return dict(
                revision=revision,
                active=active,
                style=style,
                events=events,
                closed=[r[0] for r in db.execute(
                    "SELECT id FROM closed_cards WHERE owner=? ORDER BY id", (owner,)
                )],
                providers={
                    k: {"label": v["label"], "model": v["model"]} for k, v in PRESETS.items()
                },
            ), 200
