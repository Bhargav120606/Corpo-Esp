"""Branch reply: AI text is used only when it passes the checks; anything else falls back to the library."""

from agents import branch_reply

FACTS = ["Check the sender's real domain.", "Hover over links before you click."]
GOOD = "Code MTVQ confirmed. Before you click a link in any email, check the sender's real domain and hover over the link."


def _fake(answer):
    def impl(system_prompt, question, history=None, default_mood="calm"):
        impl.seen = (system_prompt, question)
        return answer
    return impl


def test_branch_reply_ai_text_with_the_code_is_used(monkeypatch):
    fake = _fake((GOOD, "calm"))
    monkeypatch.setattr(branch_reply.llm, "generate_llm_reply", fake)
    out = branch_reply.generate_branch_note("mtvq", "Spot the phish", FACTS)
    assert out == {"text": GOOD, "source": "ai"}
    assert "MTVQ" in fake.seen[1] and "Spot the phish" in fake.seen[1] and FACTS[0] in fake.seen[1]


def test_branch_reply_no_model_falls_back_to_the_library(monkeypatch):
    monkeypatch.setattr(branch_reply.llm, "generate_llm_reply", _fake(None))
    assert branch_reply.generate_branch_note("MTVQ", "Spot the phish", FACTS) == {"text": None, "source": "library"}


def test_branch_reply_text_without_the_code_is_rejected(monkeypatch):
    monkeypatch.setattr(branch_reply.llm, "generate_llm_reply", _fake((GOOD.replace("MTVQ", "ZZZZ"), "calm")))
    assert branch_reply.generate_branch_note("MTVQ", "Spot the phish", FACTS)["text"] is None


def test_branch_reply_text_with_a_link_is_rejected(monkeypatch):
    monkeypatch.setattr(branch_reply.llm, "generate_llm_reply", _fake((GOOD + " See https://example.test now.", "calm")))
    assert branch_reply.generate_branch_note("MTVQ", "Spot the phish", FACTS)["text"] is None


def test_branch_reply_model_error_falls_back(monkeypatch):
    def boom(*args, **kwargs):
        raise RuntimeError("down")
    monkeypatch.setattr(branch_reply.llm, "generate_llm_reply", boom)
    assert branch_reply.generate_branch_note("MTVQ", "Spot the phish", FACTS)["source"] == "library"


def test_branch_reply_bad_input_never_reaches_the_model(monkeypatch):
    called = []
    monkeypatch.setattr(branch_reply.llm, "generate_llm_reply", lambda *a, **k: called.append(1))
    assert branch_reply.generate_branch_note("AB", "x", FACTS)["text"] is None
    assert branch_reply.generate_branch_note("MTVQ", "", FACTS)["text"] is None
    assert branch_reply.generate_branch_note("MTVQ", "x", [])["text"] is None
    assert called == []
