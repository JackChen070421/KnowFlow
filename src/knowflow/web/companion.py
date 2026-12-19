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
KINDS = {"ask", "alternate", "hint", "retry", "assisted", "pass", "done"}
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
    "why": "解释原理",
    "example": "另举一例",
    "explain": "解释概念",
    "method": "讲解操作顺序",
}


def teaching_summary(topic, style, intent, parent_topic=None):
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
            f"。讲完后联系上一步的{CATALOG[parent_topic]}"
        )
    validate(
        summary, json.loads((repo_root() / "schemas/llm/llm_summary.schema.json").read_bytes())
    )
    return summary


def explain(p):
    provider, model, key = (p.get(k) for k in ("provider", "model", "key"))
    topic, style, intent = (p.get(k) for k in ("topic", "style", "intent"))
    if (
        not all(isinstance(v, str) for v in (provider, model, key, topic, style, intent))
        or provider not in PRESETS
        or not MODEL_RE.fullmatch(model)
        or not re.fullmatch(r"[!-~]{1,256}", key)
        or topic not in CATALOG
        or style not in STYLES
        or intent not in INTENTS
    ):
        raise ValueError("请检查厂商、模型、Key 和知识点")
    client = OpenAICompatClient(
        provider=provider,
        base_url=PRESETS[provider]["base_url"],
        model=model,
        api_key=key,
        temperature=0.3,
        timeout=15,
        max_tokens=420,
    )
    msg = json.dumps(
        teaching_summary(topic, style, intent, p.get("parentTopic")), ensure_ascii=False
    )
    try:
        result = client.complete(
            "你是七年级数学老师。仅按 error_patterns 的 label 讲解知识点，其他统计为空占位。"
            "按指定风格用纯文本简短回答，最后给一个思考问题。不要猜测个人情况、编造教材出处或布置任务。"
            "不写链接、身份信息或 Markdown。限180字。",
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
            db.execute("BEGIN IMMEDIATE" if p is not None else "BEGIN")
            row = db.execute(
                "SELECT revision,active,style FROM books WHERE owner=?", (owner,)
            ).fetchone()
            revision, active, style = row or ("", "", "简明")
            if p is not None:
                if p.get("revision") != revision:
                    return {"error": "另一页面已更新学习记录，请刷新后重试。"}, 409
                if op in ("append", "focus"):
                    parent = p.get("parent")
                    if not isinstance(parent, str) or (
                        parent
                        and not db.execute(
                            "SELECT 1 FROM events WHERE owner=? AND id=?", (owner, parent)
                        ).fetchone()
                    ):
                        raise ValueError("无效的分支")
                    active = parent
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
                elif op == "style" and p.get("style") in STYLES:
                    style = p["style"]
                elif op == "clear":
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
            return dict(
                revision=revision,
                active=active,
                style=style,
                events=events,
                providers={
                    k: {"label": v["label"], "model": v["model"]} for k, v in PRESETS.items()
                },
            ), 200
