"""Synthetic sessions only. Exercise real HTTP guards and SQLite persistence."""

import json
import threading
from http.client import HTTPConnection

import pytest

from knowflow.web import companion, server
from knowflow.web.auth import COOKIE_NAME, Account, AuthStore


def test_private_tree_and_revision(tmp_path):
    path = tmp_path / "book.sqlite3"
    j = companion.Journal(path)
    a = Account("a", "student", "A", "Test")
    b = Account("b", "student", "B", "Other")
    item = dict(
        op="append",
        viewer="A",
        revision="",
        topic="C-026",
        kind="ask",
        question="符号？",
        answer="看除数",
        parent="",
    )
    root, status = j.handle(a, item)
    assert status == 200 and j.handle(a, item)[1] == 409
    assert j.handle(b, item)[1] == 403 and not j.handle(b)[0]["events"]
    with pytest.raises(ValueError):
        j.handle(b, dict(item, viewer="B", parent=root["active"]))
    branch, _ = j.handle(
        a, dict(item, revision=root["revision"], parent=root["active"], kind="hint")
    )
    saved, _ = companion.Journal(path).handle(a)
    assert saved == branch and saved["events"][1]["parent"] == root["active"]
    switched, _ = j.handle(
        a, dict(op="focus", parent=root["active"], viewer="A", revision=saved["revision"])
    )
    assert switched["active"] == root["active"]
    with pytest.raises(ValueError):
        j.handle(a, dict(item, revision=switched["revision"], question="sk-syntheticKey123"))
    cleared, _ = j.handle(a, dict(op="clear", viewer="A", revision=switched["revision"]))
    assert not cleared["events"] and not cleared["active"]
    assert j.handle(a, item)[1] == 409


def test_model_boundary(monkeypatch):
    seen = []

    def complete(self, system, user):
        seen.append(system + user)
        return "用数轴试一试"

    monkeypatch.setattr(companion.OpenAICompatClient, "complete", complete)
    p = dict(
        topic="C-017",
        style="举例",
        intent="why",
        provider="qwen",
        model="qwen-plus",
        key="sample-secret",
        question="private-text",
        viewer="private-user",
    )
    assert companion.explain(p)[1] == 200
    assert "不等式的基本性质" in seen[0]
    assert all(s not in seen[0] for s in ("sample-secret", "private-text", "private-user"))
    for field in ("topic", "style", "intent", "provider"):
        with pytest.raises(ValueError):
            companion.explain({**p, field: "unknown"})
    assert len(seen) == 1


@pytest.mark.parametrize("batch", ["finals-public", "finals-eval"])
def test_http_scope(tmp_path, monkeypatch, batch):
    monkeypatch.setattr(server, "repo_root", lambda: tmp_path)
    auth = AuthStore(tmp_path / "users.json", "A")
    app = server.create_server(tmp_path, {"dataset_id": batch}, 0, auth=auth, finals=True)
    worker = threading.Thread(target=app.serve_forever, daemon=True)
    worker.start()

    def request(role, header=True, method="GET"):
        headers = {"Content-Type": "application/json"}
        if role:
            token = auth.new_session(
                Account(role, role, "A" if role == "student" else None, "Test")
            )
            headers["Cookie"] = f"{COOKIE_NAME}={token}"
        if header:
            headers["X-KnowFlow-Companion"] = "1"
            headers["X-KnowFlow-Viewer"] = "A"
        conn = HTTPConnection("127.0.0.1", app.server_port, timeout=5)
        try:
            conn.request(
                method,
                "/api/finals/companion",
                json.dumps(dict(viewer="A", op="style", revision="", style="举例"))
                if method == "POST"
                else None,
                headers,
            )
            res = conn.getresponse()
            return res.status, json.loads(res.read())
        finally:
            conn.close()

    try:
        assert request(None)[0] == 401
        assert request("student", False, "POST")[0] == 403
        assert request("teacher")[0] == 403
        assert request("teacher", method="POST")[0] == 403
        assert request("student", method="POST")[0] == (200 if batch == "finals-public" else 403)
        if batch == "finals-public":
            assert request("student")[1]["style"] == "举例"
        else:
            assert request("student")[0] == 403
    finally:
        app.shutdown()
        app.server_close()
        worker.join(3)


def test_close_restore_and_scope(tmp_path):
    j = companion.Journal(tmp_path / "journal.db")
    user = Account("u", "student", "A", "test")
    other = Account("v", "student", "B", "test")
    state = j.handle(user)[0]

    def change(op, parent="", **kwargs):
        payload = dict(viewer="A", revision=state["revision"], op=op, parent=parent, **kwargs)
        result, code = j.handle(user, payload)
        assert code == 200
        state.update(result)
        return result["active"]

    entry = dict(topic="C-018", question="例子", answer="示例")
    root = change("append", kind="ask", **entry)
    child = change("append", root, kind="diverge", **entry)
    leaf = change("append", child, kind="retake", **entry)
    assert change("close", child) == root
    assert j.handle(user)[0]["closed"] == [child]
    assert not j.handle(other)[0]["closed"]
    with pytest.raises(ValueError):
        j.handle(other, dict(viewer="B", revision="", op="close", parent=child))
    assert change("focus", leaf) == leaf
    assert not state["closed"] and len(state["events"]) == 3
    assert not change("close", root)
    change("clear")
    assert not state["closed"] and not state["events"]


def test_teaching_bridge_is_controlled():
    summary = companion.teaching_summary("C-018", "简明", "plan", "C-017", "C-026", "flip", True)
    label = summary["facts"]["error_patterns"][0]["label"]
    assert "有理数的除法" in label and "不等号方向" in label and "换一种思路" in label
    for kwargs in ({"hint": "private input"}, {"bridge": "invalid"}, {"hint": []}):
        with pytest.raises(ValueError):
            companion.teaching_summary("C-018", "简明", "why", **kwargs)


def test_explanation_uses_one_clear_task(monkeypatch):
    seen = []

    def complete(self, system, user):
        seen.append((system, json.loads(user)))
        return "把三袋苹果和两袋苹果放到一起，共有五袋。"

    monkeypatch.setattr(companion.OpenAICompatClient, "complete", complete)
    result, status = companion.explain(dict(
        topic="C-004", style="简明", intent="why", focusHint="combine",
        provider="qwen", model="qwen-plus", key="sample-secret", question="private-marker",
    ))
    assert status == 200 and "五袋" in result["answer"]
    system, summary = seen[0]
    assert "第一句就回答问题" in system
    assert "只加系数" in summary["facts"]["error_patterns"][0]["label"]
    assert "private-marker" not in str(seen)


def test_advice_from_private_aggregates(tmp_path, monkeypatch):
    from knowflow.web import companion_advice as advice

    book = companion.Journal(tmp_path / "journal.db")
    owner = Account("private-name", "student", "private-learner", "private-label")
    second = Account("second", "student", "second-id", "other")
    state = book.handle(owner)[0]

    def event(who, revision, topic, kind):
        return book.handle(who, dict(
            viewer=who.student_id, op="append", revision=revision, topic=topic, parent="",
            kind=kind, question="没听懂 private-question", answer="private-answer",
        ))[0]

    event(second, "", "C-026", "pass")
    for kind in ("ask", "hint", "assisted"):
        state = event(owner, state["revision"], "C-004", kind)
    row = dict(student_id=owner.student_id, source="formal", decision="included",
               material_id="Q004", score=3, max_score=4, answer_raw="private-step")
    data = dict(materials=[dict(material_id="Q004", indicator_ids=["T01I2"])],
                attempts=[row,dict(row, source="supplement"),dict(row, student_id="second-id"),
                          dict(row, decision="quarantined")])
    step = dict(root="T01I2", category="已改正", ids=["private-record", "other", "new", "new2"],
                paths=[{"record":"private-record"}, {"record":"other"}])
    earlier = dict(step, ids=step["ids"][:2])
    monkeypatch.setattr(advice, "star_diagnosis", lambda data, sid: dict(
        history=dict(first={"combine":earlier}, formal={"combine":step})))
    calls = []

    def complete(self, system, user):
        calls.append(user)
        return json.dumps(dict(kind="student_summary",ref_id="advice",cited_ids=["C-004","combine"],
            text="上次看过提示才做对，这次先遮住提示，试着独立合并同类项。做完后说说为什么字母部分不变。"))

    monkeypatch.setattr(companion.OpenAICompatClient, "complete", complete)
    payload = dict(op="advise", viewer=owner.student_id, revision=state["revision"],
                   provider="qwen", model="qwen-plus", key="private-key", goal="先学什么",
                   focus=None, time="今天", memory="private-forgery", question="private-text")
    response, code = advice.advise(data, book, owner, payload)
    assert code == 200 and response["topic"] == "C-004" and response["skill"] == "combine"
    assert response["answer"].startswith("上次看过提示")
    assert "private" not in calls[0] and "second-id" not in calls[0] and "Q004" not in calls[0]
    facts = json.loads(calls[0])["facts"]
    assert facts["themes"] == [dict(theme="代数式与整式运算", attempts=1, percent=75)]
    assert len(facts["memory"]) == 1 and facts["memory"][0]["lastQuiz"] == "帮助后答对"
    assert facts["memory"][0]["assisted"] == 1 and not facts["memory"][0]["independent"]
    assert facts["memory"][0]["lastNeed"] == "需要更简单的解释"
    assert facts["operations"][0]["early"] == dict(observed=2, errors=2)
    assert facts["operations"][0]["recent"] == dict(observed=2, errors=0)
    assert book.handle(owner)[0] == state
    assert advice.advise(data, book, owner, dict(payload, viewer="wrong"))[1] == 403
    assert advice.advise(data, book, owner, dict(payload, revision="stale"))[1] == 409
    with pytest.raises(ValueError):
        advice.advise(data, book, owner, dict(payload, goal="private-text"))
    assert len(calls) == 1


def test_model_selects_different_topics_for_the_same_goal(tmp_path, monkeypatch):
    from knowflow.web import companion_advice as advice

    journal = companion.Journal(tmp_path / "memory.db")
    data = dict(materials=[dict(material_id="Q004", indicator_ids=["T01I2"])], attempts=[])

    def history(data, sid):
        step = dict(root="T01I2", category="已改正", ids=["a", "b"], paths=[dict(record="a")])
        if sid == "learner-a":
            step.update(category="持续存在", paths=[dict(record="a"), dict(record="b")])
        return dict(history=dict(first=dict(combine=dict(step, ids=["a"])),
                                 formal=dict(combine=step)))

    def complete(self, system, user):
        facts = json.loads(user)["facts"]
        assert facts["goal"] == "先学什么" and facts["focus"] is None
        assert facts["minutes"] == 10 and facts["style"] == "简明"
        assert set(facts["topics"]) == {"C-004", "C-026"}
        if facts["operations"][0]["recent"]["errors"]:
            assert facts["themes"][0]["percent"] == 50
            assert facts["memory"][0]["lastQuiz"] == "独立答对"
            ids = ["C-004", "combine"]
            text = "先把字母和指数一样的项圈出来，再合并系数，检查有没有漏掉负号。"
        else:
            assert facts["themes"][0]["percent"] == 100
            assert facts["memory"][0]["lastQuiz"] == "仍在尝试"
            ids = ["C-026"]
            text = "试试上次卡住的除法，先判断商的正负，最后用乘法验算。"
        return json.dumps(dict(kind="student_summary", ref_id="advice", cited_ids=ids, text=text))

    monkeypatch.setattr(advice, "star_diagnosis", history)
    monkeypatch.setattr(companion.OpenAICompatClient, "complete", complete)
    for sid, kind, score, topic in [
        ("learner-a", "pass", 2, "C-004"),
        ("learner-b", "retry", 4, "C-026"),
    ]:
        owner = Account(sid, "student", sid, "sample")
        data["attempts"].append(dict(student_id=sid, source="formal", decision="included",
                                     material_id="Q004", score=score, max_score=4))
        event = dict(viewer=sid, op="append", revision="", topic="C-026", parent="",
                     kind=kind, question="练习", answer="记录")
        state = journal.handle(owner, event)[0]
        payload = dict(viewer=sid, revision=state["revision"], provider="qwen", model="qwen-plus",
                       key="demo-secret", goal="先学什么", minutes=10)
        result, code = advice.advise(data, journal, owner, payload)
        assert code == 200 and result["topic"] == topic
        entry = dict(event, **result, revision=state["revision"], kind="ask", adviceSource="ai")
        journal.handle(owner, entry)
        saved = journal.handle(owner)[0]
        assert saved["events"][-1]["adviceSource"] == "ai"
        assert advice.memory_digest(saved)[0]["lastAdviceSkill"] == result["skill"]
        with pytest.raises(ValueError):
            journal.handle(owner, dict(entry, revision=saved["revision"], skill="flip"))
        assert journal.handle(owner)[0] == saved


def test_advice_validation_and_bounded_retry(tmp_path, monkeypatch):
    from knowflow.web import companion_advice as advice

    j = companion.Journal(tmp_path / "memory.db")
    owner = Account("demo", "student", "learner", "sample")
    data = dict(materials=[], attempts=[])
    monkeypatch.setattr(advice, "star_diagnosis",
                        lambda *_: dict(history=dict(first={}, formal={})))
    p = dict(viewer="learner", revision="", provider="qwen", model="qwen-plus",
             key="mock-key", goal="如何提高", focus="C-004")
    summary = advice.advice_summary(data, "learner", j.handle(owner)[0], p)
    valid = dict(kind="student_summary", ref_id="advice", cited_ids=["C-004"],
                 text="先试着找出字母和指数都一样的项，检查有没有把不同次方合到一起。")
    for bad in [dict(cited_ids=["C-026"]), dict(cited_ids=["C-004", "combine"]),
                dict(text="你的弱项是合并同类项，这就是你反复出错的原因。"),
                dict(text="上次你看过提示才答对，今天接着做一道题怎么样？"),
                dict(text="测验得分率为99%，再接再厉，今天继续做这道题。")]:
        with pytest.raises(ValueError):
            advice.checked_advice(json.dumps(dict(valid, **bad)), summary, p["key"])
    calls = []

    def complete(self, system, user):
        calls.append(user)
        if len(calls) == 1:
            return "invalid"
        if len(calls) == 2:
            return json.dumps(valid)
        raise advice.LLMError("auth", "sensitive")

    monkeypatch.setattr(companion.OpenAICompatClient, "complete", complete)
    assert advice.advise(data, j, owner, p)[0]["answer"] == valid["text"]
    assert len(calls) == 2 and calls[0] == calls[1]
    result, status = advice.advise(data, j, owner, p)
    assert status == 502 and result["reason"] == "auth" and "sensitive" not in str(result)
    assert len(calls) == 3 and not j.handle(owner)[0]["events"]
