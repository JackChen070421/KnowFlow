"""A closed vocabulary of aggregate mathematical patterns. No record input at this boundary."""

import json
from functools import lru_cache
from hashlib import sha256
from typing import NamedTuple

from jsonschema import Draft202012Validator

from knowflow.contracts import repo_root
from knowflow.llm.client import LLMError
from knowflow.llm.contract import MUST_NOT_INFER, forbidden_text

REF = "IS-000-01"  # Constant, synthetic reference. Never maps to a learner.


class Pattern(NamedTuple):
    description: str
    skill: str
    anchor: str
    reasons: tuple[str, ...]


PATTERNS = {
    "neg_keep_exact": Pattern(
        "单未知数不等式，负系数归一，商正确，方向保持", "flip", "pair", ("direction",)
    ),
    "pos_reverse_exact": Pattern(
        "单未知数不等式，正系数归一，商正确，方向反转", "positive", "pair", ("direction",)
    ),
    "neg_reverse_opposite": Pattern(
        "单未知数不等式，负系数归一，方向反转，商仅符号与计算不符", "quotient", "pair", ("sign",)
    ),
    "neg_equation_opposite": Pattern(
        "一元方程，负系数归一，商仅符号与计算不符", "quotient", "pair", ("sign",)
    ),
    "move_same_sign": Pattern(
        "等式或不等式中常数跨边，系数与方向不变，结果对应常数仍用原符号",
        "transfer",
        "pair",
        ("movement",),
    ),
}
TERMINAL = {
    "system": ("核验方程组的解", "check_system"),
    "application": ("核验建模结果与实际条件", "check_model"),
    "general": ("说明代数结论的一般性", "explain"),
    "integer": ("说明实际取值或整数界限", "meaning"),
    "solution": ("检验单个方程或不等式的解", "check"),
}
for name, (target, operation) in TERMINAL.items():
    for earlier in (False, True):
        PATTERNS[name + ("_prior" if earlier else "_only")] = Pattern(
            "要求"
            + target
            + "，有运算记录，未检出明确的说明或检验标志，"
            + ("上游已有明确错误" if earlier else "上游没有已定位错误"),
            operation,
            "whole",
            ("dependency", "omission") if earlier else ("omission",),
        )

PROMPT = """任务是给教师选取核查方向，并非判断学生已经犯错。只分析 facts.error_patterns 的抽象模式。
其它统计字段均为空占位，不推断个人学情。选择和模式相符的操作、范围、核查原因和把握。
操作代码：flip 负数除法方向，positive 正数除法方向，quotient 商的正负，transfer 移项，
check 单式检验，check_system 方程组验解，check_model 实际条件核验，explain 一般性说明，meaning 实际取值。
范围：pair 相邻变形，whole 全文说明或检验。
原因：sign 商符号，direction 方向，movement 移项，dependency 需要排查前错对末项的连带影响，
omission 需要检查是否遗漏独立说明。未检出标志不能断言漏写，有上游错误时权衡是否重复归因。
把握 high/medium/low 只评价核查方向与模式的匹配程度。
输出严格 JSON，只有一个标签。type 必须原样写 procedure_gap，操作仅填在 rationale 中。
rationale 只允许四个英文代码以竖线分隔，禁止添加标点、空格、中文或解释。
格式示例（内容仅示意，请根据当前输入重新选择代码）：
{"kind":"issue_labeling","ref_id":"IS-000-01","cited_ids":["IS-000-01"],"issue_labels":[{"issue_id":"IS-000-01","type":"procedure_gap","rationale":"check|whole|omission|medium"}]}
无法选择核查方向时，type 改为 insufficient_evidence，rationale 填 unknown|none|unclear|low。
只返回 JSON，不输出任何额外文字。""" + forbidden_text()


@lru_cache(maxsize=3)
def validator(name):
    path = repo_root() / "schemas" / (name + ".schema.json")
    return Draft202012Validator(json.loads(path.read_bytes()))


def summary(key):
    if key not in PATTERNS:
        raise ValueError("pattern outside vocabulary")
    # An abstract example, not one count per learner or one request per attempt.
    obj = dict(
        summary_id="step-pattern",
        scope="issue",
        ref_id=REF,
        locale="zh-CN",
        audience="teacher",
        facts=dict(
            dataset_id="abstract-pattern",
            observed_records=0,
            correct=0,
            wrong=0,
            not_attempted=0,
            mastery=None,
            confidence="low",
            evidence_count=0,
            status="insufficient_evidence",
            evidence_action="pending",
            coverage_ratio=0,
            error_patterns=[dict(label=PATTERNS[key].description, count=1, material_ids=[])],
        ),
        constraints=dict(
            must_not_infer=list(MUST_NOT_INFER), allowed_numbers=[0, 1], allowed_ids=[REF]
        ),
    )
    if not validator("llm/llm_summary").is_valid(obj):
        raise ValueError("invalid pattern summary")
    return obj


def prompt_digest():
    return sha256(
        json.dumps([PROMPT, {k: summary(k) for k in sorted(PATTERNS)}], sort_keys=True).encode()
    ).hexdigest()


def empty(state):
    return dict(state=state, skill=None, anchor=None, reason=None, confidence=None)


def checked(key, d):
    """Validate an API decision and a replayed one identically."""
    if d["state"] in {"invalid", "unavailable", "abstain"} and d == empty(d["state"]):
        return d
    p = PATTERNS[key]
    if (
        d["state"] == "valid"
        and d["anchor"] == p.anchor
        and d["skill"] == p.skill
        and d["reason"] in p.reasons
        and d["confidence"] in ("low", "medium", "high")
    ):
        return d
    raise ValueError("model label disagrees with local evidence")


def _unique(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("duplicate model key")
    return result


def parse_response(key, text):
    if not isinstance(text, str) or len(text) > 1800:
        raise ValueError("invalid length")
    obj = json.loads(text, object_pairs_hook=_unique)
    if (
        not validator("llm/llm_response").is_valid(obj)
        or set(obj) != {"kind", "ref_id", "cited_ids", "issue_labels"}
        or obj["kind"] != "issue_labeling"
        or obj["ref_id"] != REF
        or obj["cited_ids"] != [REF]
        or len(obj["issue_labels"]) != 1
    ):
        raise ValueError("untrusted model output")
    label = obj["issue_labels"][0]
    if label["issue_id"] != REF:
        raise ValueError("foreign reference")
    if (
        label["type"] == "insufficient_evidence"
        and label["rationale"] == "unknown|none|unclear|low"
    ):
        return empty("abstain")
    if label["type"] != "procedure_gap":
        raise ValueError("unsupported type")
    skill, anchor, reason, confidence = label["rationale"].split("|")
    return checked(
        key, dict(state="valid", skill=skill, anchor=anchor, reason=reason, confidence=confidence)
    )


def decide(key, client):
    user = json.dumps(summary(key), ensure_ascii=False, sort_keys=True)
    try:
        text = client.complete(PROMPT, user)
        return parse_response(key, text)
    except (LLMError, OSError):
        return empty("unavailable")
    except (ValueError, TypeError, AttributeError, RecursionError):
        # Never log, save or echo untrusted model text.
        return empty("invalid")
