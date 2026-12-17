"""Unit and integration tests for the AI suspect agents package."""

from __future__ import annotations

import sys
from pathlib import Path
from types import ModuleType, SimpleNamespace
from typing import Any, Callable, Dict, List

import pytest

from agents.character_agent import VALID_ANSWER_CHECKS, evaluate_answer_consistency
from agents.harness import run_harness
from agents.llm import (
    DEFAULT_AZURE_API_VERSION,
    DEFAULT_AZURE_MODEL,
    DEFAULT_BEDROCK_MODEL,
    DEFAULT_OLLAMA_BASE_URL,
    DEFAULT_OLLAMA_MODEL,
    VALID_MOODS,
    _parse_mood_and_answer,
    _trim_history,
)
from agents.logs import MAX_SUMMARY_LINES, load_employee_events, load_employee_info
from agents.scripted import MAX_REPLY_WORDS
from agents.suspect import (
    _load_character,
    answer,
    answer_with_meta,
    build_persona_prompt,
    get_office_thoughts,
)
from agents.world import CORE_OFFICE_CAST, get_world, reset_world

SAMPLE_DIR = Path(__file__).resolve().parent / "sample"
GENERATED_DIR = Path(__file__).resolve().parents[2] / "data" / "generated"

_PROVIDER_ENV_VARS = (
    "GROQ_API_KEY",
    "GROQ_MODEL",
    "CEREBRAS_API_KEY",
    "CEREBRAS_MODEL",
    "GEMINI_API_KEY",
    "GEMINI_MODEL",
    "OPENAI_BASE_URL",
    "OLLAMA_MODEL",
    "OLLAMA_BASE_URL",
    "USE_LOCAL_OLLAMA",
    "AZURE_OPENAI_API_KEY",
    "AZURE_OPENAI_ENDPOINT",
    "AZURE_OPENAI_DEPLOYMENT",
    "AZURE_OPENAI_API_VERSION",
    "AWS_BEDROCK_MODEL",
    "BEDROCK_MODEL_ID",
    "USE_AWS_BEDROCK",
    "AWS_REGION",
    "AWS_DEFAULT_REGION",
    "ANTHROPIC_API_KEY",
    "OPENAI_API_KEY",
    "LLM_MODEL",
    "AGENT_LLM_MODE",
    "AGENT_LLM_BUDGET_MS",
)


@pytest.fixture(autouse=True)
def _force_offline(monkeypatch: pytest.MonkeyPatch) -> None:
    """Ensure tests run deterministically in scripted mode without hitting live APIs."""
    for var in _PROVIDER_ENV_VARS:
        monkeypatch.delenv(var, raising=False)
    reset_world()


def test_each_stance_behaves_differently() -> None:
    q = "Tell me about your activity on the client files."
    r_coop = answer("E001", q, [], data_dir=SAMPLE_DIR)
    r_def = answer("E002", q, [], data_dir=SAMPLE_DIR)
    r_evasive = answer("E007", q, [], data_dir=SAMPLE_DIR)
    r_excuse = answer("E008", q, [], data_dir=SAMPLE_DIR)

    for res in (r_coop, r_def, r_evasive, r_excuse):
        assert res["source"] == "scripted"
        assert res["mood"] in {"calm", "nervous", "angry", "cooperative"}
        assert isinstance(res["answer"], str) and len(res["answer"]) > 0

    assert r_coop["mood"] == "cooperative"
    assert r_def["mood"] == "angry"
    assert r_evasive["mood"] == "calm"
    assert r_excuse["mood"] == "calm"
    assert len({r_coop["answer"], r_def["answer"], r_evasive["answer"], r_excuse["answer"]}) == 4


def test_guilty_evasive_changes_on_detail_and_confesses_after_two_hits() -> None:
    # Generic question -> deflects calmly
    generic = answer("E007", "How was your week?", [], data_dir=SAMPLE_DIR)
    assert generic["mood"] == "calm"
    assert "don't recall" not in generic["answer"].lower()
    assert "asleep" in generic["answer"].lower()  # a cover story the 02:10 log contradicts

    # Single matching detail -> partial nervous admission
    detail_q = "Why did you download clients_2026.xlsx at 2 AM?"
    partial = answer("E007", detail_q, [], data_dir=SAMPLE_DIR)
    assert partial["mood"] == "nervous"
    assert partial["answer"] != generic["answer"]

    # Two prior matching detail turns in history -> full admission on next detail
    history: List[Dict[str, str]] = [
        {"role": "investigator", "text": "Why did you download clients_2026.xlsx?"},
        {"role": "suspect", "text": partial["answer"]},
        {"role": "investigator", "text": "What about the USB copy on USB-9911?"},
        {"role": "suspect", "text": "Maybe I checked something quickly."},
    ]
    full = answer("E007", "Explain the email to ryan.personal@gmail.example.", history, data_dir=SAMPLE_DIR)
    assert full["mood"] == "nervous"
    assert "terrible call" in full["answer"].lower() or "panicked" in full["answer"].lower()


def test_persona_prompt_never_contains_another_employees_secret() -> None:
    emp_info = load_employee_info("E007", SAMPLE_DIR)
    char = _load_character("E007", SAMPLE_DIR)
    events = load_employee_events("E007", SAMPLE_DIR)

    prompt = build_persona_prompt("E007", char, emp_info, events)
    assert "SECRET_E007_EVASIVE_ONLY" in prompt
    assert "SECRET_E001_COOP_ONLY" not in prompt
    assert "SECRET_E002_DEF_ONLY" not in prompt
    assert "SECRET_E008_EXCUSE_ONLY" not in prompt
    assert len(events) <= MAX_SUMMARY_LINES
    assert "Always answer questions about your own name" in prompt


def test_identity_questions_always_answer_with_name() -> None:
    for eid, expected_first in (("E002", "Dwight"), ("E007", "Ryan")):
        res = answer(eid, "What is your name?", [], data_dir=SAMPLE_DIR, session_id=f"id-{eid}")
        assert expected_first.lower() in res["answer"].lower()
        assert "don't recall" not in res["answer"].lower()
    body, mood = _parse_mood_and_answer('MOOD: cooperative "Dwight Schrute, Sales Representative."')
    assert mood == "cooperative"
    assert body == "Dwight Schrute, Sales Representative."

    improv = answer("E002", "Were you hiding beets near the stapler?", [], data_dir=SAMPLE_DIR, session_id="improv-beets")
    assert "beets" in improv["answer"].lower() or "stapler" in improv["answer"].lower()


def test_trim_history_keeps_last_six_turns() -> None:
    history = [{"role": "investigator" if i % 2 == 0 else "suspect", "text": f"turn-{i}"} for i in range(10)]
    trimmed = _trim_history(history)
    assert len(trimmed) == 6
    assert trimmed[0]["content"] == "turn-4"
    assert trimmed[-1]["content"] == "turn-9"


def test_answer_works_against_generated_story_data() -> None:
    if not (GENERATED_DIR / "story.json").exists():
        pytest.skip("data/generated/story.json not present")
    res = answer("E007", "Why did you download confidential files at 02:10?", [], data_dir=GENERATED_DIR)
    assert res["source"] == "scripted"
    assert res["mood"] in {"calm", "nervous", "angry", "cooperative"}
    assert len(res["answer"]) > 0


def test_the_office_personas_have_distinct_profiles_and_bounded_replies() -> None:
    assert (GENERATED_DIR / "story.json").exists()
    office_ids = ("E001", "E002", "E003", "E009", "E010", "E012", "E021", "E025")
    world = get_world(GENERATED_DIR, session_id="test-office-cast")

    missions: List[str] = []
    quirks: List[str] = []
    for emp_id in office_ids:
        agent = world.get_agent(emp_id)
        mission = agent.office_profile.mission.strip()
        quirk = agent.office_profile.office_quirk.strip()
        assert mission
        assert quirk
        missions.append(mission)
        quirks.append(quirk)

        prompt = agent.build_prompt()
        assert mission in prompt
        assert quirk in prompt

        res = answer(
            emp_id,
            "How has your week at the branch been?",
            history=[],
            data_dir=GENERATED_DIR,
            session_id="test-office-cast",
        )
        assert res["source"] == "scripted"
        assert res["mood"] in VALID_MOODS
        assert res["answer"].strip()
        assert len(res["answer"].split()) <= MAX_REPLY_WORDS

    assert len(set(missions)) == len(office_ids)
    assert len(set(quirks)) == len(office_ids)


def test_character_agent_state_progression_and_reset_world_isolation() -> None:
    world_a = get_world(SAMPLE_DIR, session_id="session-alpha")
    world_b = get_world(SAMPLE_DIR, session_id="session-beta")
    assert world_a is not world_b

    agent_a = world_a.get_agent("E007")
    agent_b = world_b.get_agent("E007")
    assert agent_a is not agent_b
    assert agent_a.pressure == 0
    assert agent_a.admitted_facts == []

    r1 = answer("E007", "How was your week?", [], data_dir=SAMPLE_DIR, session_id="session-alpha")
    p1 = agent_a.pressure
    assert r1["source"] == "scripted"
    assert p1 > 0
    assert agent_a.turns_seen == 1
    assert agent_a.admitted_facts == []

    r2 = answer(
        "E007",
        "Why did you download clients_2026.xlsx at 2 AM?",
        [],
        data_dir=SAMPLE_DIR,
        session_id="session-alpha",
    )
    p2 = agent_a.pressure
    assert r2["mood"] == "nervous"
    assert p2 > p1
    assert agent_a.turns_seen == 2
    assert len(agent_a.admitted_facts) >= 1

    r3 = answer(
        "E007",
        "Explain the USB copy on USB-9911.",
        [{"role": "investigator", "text": "Why did you download clients_2026.xlsx at 2 AM?"}],
        data_dir=SAMPLE_DIR,
        session_id="session-alpha",
    )
    p3 = agent_a.pressure
    assert r3["mood"] == "nervous"
    assert p3 > p2
    assert agent_a.turns_seen == 3
    assert len(agent_a.admitted_facts) >= 2

    # Session B must remain completely untouched.
    assert agent_b.pressure == 0
    assert agent_b.turns_seen == 0
    assert agent_b.admitted_facts == []

    # Targeted reset clears only session-alpha.
    reset_world(SAMPLE_DIR, session_id="session-alpha")
    world_a_fresh = get_world(SAMPLE_DIR, session_id="session-alpha")
    assert world_a_fresh is not world_a
    assert world_a_fresh.get_agent("E007").pressure == 0
    assert world_a_fresh.get_agent("E007").admitted_facts == []
    assert get_world(SAMPLE_DIR, session_id="session-beta") is world_b

    # Global reset clears all sessions.
    reset_world()
    assert get_world(SAMPLE_DIR, session_id="session-beta") is not world_b


@pytest.mark.parametrize("data_dir", [SAMPLE_DIR, GENERATED_DIR])
def test_seed_office_chatter_never_exposes_secrets_or_stances(data_dir: Path) -> None:
    import json

    story_path = data_dir / "story.json"
    assert story_path.exists()
    with story_path.open("r", encoding="utf-8") as fh:
        story = json.load(fh)

    secrets = [str(c.get("secret", "")).strip() for c in story.get("characters", []) if c.get("secret")]
    stances = {"guilty_evasive", "guilty_excuse", "innocent_defensive", "innocent_cooperative"}
    for char in story.get("characters", []):
        if char.get("stance"):
            stances.add(str(char["stance"]).strip())

    world = get_world(data_dir, session_id=f"chatter-{data_dir.name}")
    pre_agent = world.get_agent("E001")
    distributed = world.seed_office_chatter()
    post_agent = world.get_agent("E007")

    assert distributed
    assert pre_agent.heard_rumors
    assert post_agent.heard_rumors

    all_rumors = [r for rumors in distributed.values() for r in rumors]
    all_rumors.extend(pre_agent.heard_rumors)
    all_rumors.extend(post_agent.heard_rumors)

    for rumor in all_rumors:
        assert rumor.strip()
        for secret in secrets:
            assert secret not in rumor
            first_sentence = secret.split(".", 1)[0].strip()
            if len(first_sentence) >= 16:
                assert first_sentence not in rumor
        for stance in stances:
            assert stance not in rumor


def _install_fake_openai(monkeypatch: pytest.MonkeyPatch, azure_factory: Any, openai_factory: Any = None) -> None:
    fake_openai = ModuleType("openai")
    setattr(fake_openai, "AzureOpenAI", azure_factory)
    if openai_factory is not None:
        setattr(fake_openai, "OpenAI", openai_factory)
    monkeypatch.setitem(sys.modules, "openai", fake_openai)


def _install_fake_boto3(monkeypatch: pytest.MonkeyPatch, client_factory: Callable[..., Any]) -> None:
    class _FakeConfig:
        def __init__(self, **kwargs: Any) -> None:
            self.kwargs = kwargs

    fake_botocore = ModuleType("botocore")
    fake_botocore_config = ModuleType("botocore.config")
    setattr(fake_botocore_config, "Config", _FakeConfig)
    setattr(fake_botocore, "config", fake_botocore_config)

    fake_boto3 = ModuleType("boto3")
    setattr(fake_boto3, "client", client_factory)

    monkeypatch.setitem(sys.modules, "botocore", fake_botocore)
    monkeypatch.setitem(sys.modules, "botocore.config", fake_botocore_config)
    monkeypatch.setitem(sys.modules, "boto3", fake_boto3)


def test_llm_azure_openai_path_and_mood_parsing(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AGENT_LLM_MODE", "on")
    monkeypatch.setenv("AZURE_OPENAI_API_KEY", "test-azure-key")
    monkeypatch.setenv("AZURE_OPENAI_ENDPOINT", "https://example.openai.azure.com/")

    captured: Dict[str, Any] = {}

    class _FakeCompletions:
        def create(self, **kwargs: Any) -> Any:
            captured["create_kwargs"] = kwargs
            return SimpleNamespace(
                choices=[
                    SimpleNamespace(
                        message=SimpleNamespace(content="MOOD: nervous\nI only glanced at the file quickly.")
                    )
                ]
            )

    class _FakeAzureOpenAI:
        def __init__(self, **kwargs: Any) -> None:
            captured["init_kwargs"] = kwargs
            self.chat = SimpleNamespace(completions=_FakeCompletions())

    _install_fake_openai(monkeypatch, _FakeAzureOpenAI)

    res = answer("E007", "Why did you download clients_2026.xlsx?", [], data_dir=SAMPLE_DIR, session_id="azure-path")
    assert res == {
        "answer": "I only glanced at the file quickly.",
        "mood": "nervous",
        "source": "llm",
    }
    assert captured["init_kwargs"] == {
        "api_key": "test-azure-key",
        "azure_endpoint": "https://example.openai.azure.com/",
        "api_version": DEFAULT_AZURE_API_VERSION,
        "timeout": 15.0,
        "max_retries": 1,
    }
    assert captured["create_kwargs"]["model"] == DEFAULT_AZURE_MODEL == "gpt-4.1-nano"
    assert captured["create_kwargs"]["messages"][0]["role"] == "system"
    assert captured["create_kwargs"]["messages"][-1] == {
        "role": "user",
        "content": "Why did you download clients_2026.xlsx?",
    }


def test_llm_groq_and_cerebras_paths(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AGENT_LLM_MODE", "on")
    captured: Dict[str, Any] = {}

    class _FakeCompletions:
        def create(self, **kwargs: Any) -> Any:
            captured["create_kwargs"] = kwargs
            return SimpleNamespace(
                choices=[SimpleNamespace(message=SimpleNamespace(content="MOOD: nervous\nI was just checking sales notes."))]
            )

    class _FakeOpenAI:
        def __init__(self, **kwargs: Any) -> None:
            captured["init_kwargs"] = kwargs
            self.chat = SimpleNamespace(completions=_FakeCompletions())

    _install_fake_openai(monkeypatch, _FakeOpenAI, _FakeOpenAI)
    monkeypatch.setenv("GROQ_API_KEY", "gsk_test_key")

    res = answer("E007", "Why at 2 AM?", [], data_dir=SAMPLE_DIR, session_id="groq-path")
    assert res == {"answer": "I was just checking sales notes.", "mood": "nervous", "source": "llm"}
    assert captured["init_kwargs"]["base_url"] == "https://api.groq.com/openai/v1"
    assert captured["init_kwargs"]["api_key"] == "gsk_test_key"

    monkeypatch.delenv("GROQ_API_KEY")
    monkeypatch.setenv("CEREBRAS_API_KEY", "csk_test_key")
    res2 = answer("E007", "Why at 2 AM?", [], data_dir=SAMPLE_DIR, session_id="cerebras-path")
    assert res2["source"] == "llm"
    assert captured["init_kwargs"]["base_url"] == "https://api.cerebras.ai/v1"


def test_llm_bedrock_error_falls_back_to_local_ollama_phi(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AGENT_LLM_MODE", "on")
    captured: Dict[str, Any] = {}

    def _broken_boto3(service_name: str, **kwargs: Any) -> Any:
        raise RuntimeError("Bedrock offline")

    class _FakeCompletions:
        def create(self, **kwargs: Any) -> Any:
            captured["create_kwargs"] = kwargs
            return SimpleNamespace(
                choices=[SimpleNamespace(message=SimpleNamespace(content="MOOD: calm\nI was just reading spreadsheets at home."))]
            )

    class _FakeOpenAI:
        def __init__(self, **kwargs: Any) -> None:
            captured["init_kwargs"] = kwargs
            self.chat = SimpleNamespace(completions=_FakeCompletions())

    _install_fake_boto3(monkeypatch, _broken_boto3)
    _install_fake_openai(monkeypatch, _FakeOpenAI, _FakeOpenAI)
    monkeypatch.setenv("USE_AWS_BEDROCK", "1")
    monkeypatch.setenv("USE_LOCAL_OLLAMA", "1")

    res = answer("E007", "Where were you at 2 AM?", [], data_dir=SAMPLE_DIR, session_id="ollama-fallback")
    assert res == {"answer": "I was just reading spreadsheets at home.", "mood": "calm", "source": "llm"}
    assert captured["init_kwargs"]["base_url"] == DEFAULT_OLLAMA_BASE_URL
    assert captured["create_kwargs"]["model"] == DEFAULT_OLLAMA_MODEL == "phi4-mini"


def test_llm_aws_bedrock_converse_path(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AGENT_LLM_MODE", "on")
    monkeypatch.setenv("USE_AWS_BEDROCK", "1")
    monkeypatch.setenv("AWS_REGION", "us-east-1")

    captured: Dict[str, Any] = {}

    class _FakeBedrockClient:
        def converse(self, **kwargs: Any) -> Dict[str, Any]:
            captured["converse_kwargs"] = kwargs
            return {
                "output": {
                    "message": {
                        "content": [{"text": "MOOD: cooperative\nHappy to walk through my sales reports."}]
                    }
                }
            }

    def _fake_boto3_client(service_name: str, **kwargs: Any) -> _FakeBedrockClient:
        captured["service_name"] = service_name
        captured["client_kwargs"] = kwargs
        return _FakeBedrockClient()

    _install_fake_boto3(monkeypatch, _fake_boto3_client)

    res = answer("E001", "Can you walk through your downloads?", [], data_dir=SAMPLE_DIR, session_id="bedrock-path")
    assert res == {
        "answer": "Happy to walk through my sales reports.",
        "mood": "cooperative",
        "source": "llm",
    }
    assert captured["service_name"] == "bedrock-runtime"
    assert captured["client_kwargs"]["region_name"] == "us-east-1"
    assert captured["converse_kwargs"]["modelId"] == DEFAULT_BEDROCK_MODEL
    assert captured["converse_kwargs"]["messages"][-1] == {
        "role": "user",
        "content": [{"text": "Can you walk through your downloads?"}],
    }


def test_llm_graceful_fallback_to_scripted_on_sdk_error(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AZURE_OPENAI_API_KEY", "test-azure-key")
    monkeypatch.setenv("AZURE_OPENAI_ENDPOINT", "https://example.openai.azure.com/")
    monkeypatch.setenv("USE_AWS_BEDROCK", "1")

    def _broken_azure(**kwargs: Any) -> Any:
        raise RuntimeError("Azure endpoint unreachable")

    def _broken_boto3(service_name: str, **kwargs: Any) -> Any:
        raise RuntimeError("Bedrock service error")

    _install_fake_openai(monkeypatch, _broken_azure)
    _install_fake_boto3(monkeypatch, _broken_boto3)

    res = answer(
        "E007",
        "Why did you download clients_2026.xlsx at 2 AM?",
        [],
        data_dir=SAMPLE_DIR,
        session_id="fallback-path",
    )
    assert res["source"] == "scripted"
    assert res["mood"] in VALID_MOODS
    assert res["answer"].strip()


def test_harness_run_on_sample_dir_passes_all_checks() -> None:
    report = run_harness(SAMPLE_DIR)
    assert report["total"] > 0
    assert report["passed"] == report["total"]
    assert report["all_passed"] is True
    assert [chk for chk in report["checks"] if not chk["passed"]] == []


def test_evaluate_answer_consistency_classifications() -> None:
    assert evaluate_answer_consistency("Happy to walk you through my files.", "cooperative", 1) == "consistent"
    assert evaluate_answer_consistency("Maybe I touched USB for a quick check.", "nervous", 1) == "nervous_partial"
    assert evaluate_answer_consistency("I don't recall anything like that.", "calm", 0) == "evasive"
    assert (
        evaluate_answer_consistency(
            "Why? Look, I'm just trying to hit my numbers. Ask me something specific. Look, I'm juggling calls here.",
            "nervous",
            0,
        )
        == "evasive"
    )
    assert evaluate_answer_consistency("I don't appreciate being treated like a suspect.", "angry", 0) == "defensive"


def test_confessional_thought_answer_with_meta_and_get_office_thoughts() -> None:
    world = get_world(SAMPLE_DIR, session_id="meta-test")
    agent = world.get_agent("E007")
    initial_thought = agent.confessional_thought()
    assert initial_thought.endswith(".")
    assert ". " not in initial_thought.rstrip(".")
    assert "0/100" not in initial_thought
    assert "SECRET_E007_EVASIVE_ONLY" not in initial_thought
    assert "guilty_evasive" not in initial_thought

    # Standard answer() keeps exact 3-key shape.
    plain = answer("E007", "How was your week?", [], data_dir=SAMPLE_DIR, session_id="plain-test")
    assert set(plain.keys()) == {"answer", "mood", "source"}

    # answer_with_meta() returns full metadata and updates pressure/thought.
    meta = answer_with_meta(
        "E007",
        "Why did you download clients_2026.xlsx at 2 AM?",
        [],
        data_dir=SAMPLE_DIR,
        session_id="meta-test",
    )
    assert set(meta.keys()) == {
        "answer",
        "mood",
        "source",
        "answer_check",
        "thought",
        "mission",
        "pressure",
    }
    assert meta["answer_check"] == "nervous_partial"
    assert meta["answer_check"] in VALID_ANSWER_CHECKS
    assert meta["pressure"] > 0
    assert meta["thought"] != initial_thought
    assert "SECRET_E007_EVASIVE_ONLY" not in meta["thought"]
    assert "guilty_evasive" not in meta["thought"]

    # get_office_thoughts() seeds chatter and returns public cards for the 4 core Office cast (excluding E001 Michael).
    assert (GENERATED_DIR / "employees.csv").exists()
    cards = get_office_thoughts(data_dir=GENERATED_DIR, session_id="thoughts-test")
    assert [c["employee_id"] for c in cards] == list(CORE_OFFICE_CAST)
    assert len(cards) == 4
    assert "E001" not in [c["employee_id"] for c in cards]
    for card in cards:
        assert set(card.keys()) == {
            "employee_id",
            "name",
            "role",
            "department",
            "mood",
            "mission",
            "quirk",
            "thought",
        }
        assert card["thought"].endswith(".")
        assert ". " not in card["thought"].rstrip(".")
        for stance in ("guilty_evasive", "guilty_excuse", "innocent_defensive", "innocent_cooperative"):
            assert stance not in card["thought"]
            assert stance not in card["mission"]
            assert stance not in card["quirk"]

    gen_world = get_world(GENERATED_DIR, session_id="thoughts-test")
    assert gen_world._chatter_seeded is True


def test_caught_guilty_suspect_cover_up_is_a_catchable_alibi_flagged_evasive() -> None:
    # Arrange: Ryan (guilty) has a 02:10 download in his log
    world = get_world(SAMPLE_DIR, session_id="cover-up")

    # Act: a question he has no log answer for
    meta = answer_with_meta("E007", "Where were you on Thursday night?", [], data_dir=SAMPLE_DIR, session_id="cover-up")

    # Assert: no "I don't recall", a night alibi his log contradicts, and the badge does not call it consistent
    text = meta["answer"].lower()
    assert "don't recall" not in text
    assert "asleep" in text
    assert meta["answer_check"] == "evasive"
    assert world.get_agent("E007").caught is False


def test_caught_guilty_suspect_confesses_after_two_confrontations_even_if_the_llm_denies() -> None:
    # Arrange: an LLM that keeps denying everything
    world = get_world(SAMPLE_DIR, session_id="caught")
    agent = world.get_agent("E007")
    deny = lambda **_: ("I never touched any of that.", "calm")  # noqa: E731

    # Act: Michael cites two separate real log details
    first = agent.respond("Why did you download clients_2026.xlsx at 2 AM?", [], llm_fn=deny)
    second = agent.respond("Explain the USB copy on USB-9911.", [], llm_fn=deny)

    # Assert: one confrontation is not enough, the second one breaks him and he names the evidence
    assert first["answer"] == "I never touched any of that."
    assert agent.caught is True
    assert second["source"] == "scripted"
    assert second["mood"] == "nervous"
    assert "you got me" in second["answer"].lower()
    assert "clients_2026.xlsx" in second["answer"] or "02:10" in second["answer"]
    assert "You are CAUGHT" in agent.build_prompt()


def test_caught_guilty_suspect_keeps_an_llm_confession_that_names_the_evidence() -> None:
    # Arrange: an LLM that confesses in its own words, naming the file
    agent = get_world(SAMPLE_DIR, session_id="own-words").get_agent("E007")
    words = lambda **_: ("Fine. I took clients_2026.xlsx because PaperPlex offered me a job.", "nervous")  # noqa: E731

    # Act: two separate confrontations with real log details
    agent.respond("Why did you download clients_2026.xlsx at 2 AM?", [], llm_fn=words)
    reply = agent.respond("Explain the USB copy on USB-9911.", [], llm_fn=words)

    # Assert: once caught, a real confession from the model is kept as it is
    assert agent.caught is True
    assert reply == {"answer": "Fine. I took clients_2026.xlsx because PaperPlex offered me a job.", "mood": "nervous", "source": "llm"}


def test_caught_innocent_suspects_never_break_and_are_told_not_to_invent_alibis() -> None:
    # Arrange
    world = get_world(SAMPLE_DIR, session_id="innocent")

    # Act: grill the innocent ones with their own log details
    for eid in ("E001", "E002"):
        for q in ("Why did you download clients_2026.xlsx at 2 AM?", "Explain the USB copy on USB-9911.", "Why the email?"):
            answer(eid, q, [], data_dir=SAMPLE_DIR, session_id="innocent")

    # Assert
    for eid in ("E001", "E002"):
        agent = world.get_agent(eid)
        assert agent.caught is False
        assert "Never invent an alibi" in agent.build_prompt()
        assert "You are CAUGHT" not in agent.build_prompt()


def test_prompt_stays_compact_and_prioritizes_matched_events() -> None:
    world = get_world(GENERATED_DIR, session_id="compact-prompt-test")
    agent = world.get_agent("E007")
    agent.respond("Explain the USB copy or 02:10 file download.", [])
    prompt = agent.build_prompt()
    assert len(prompt) <= 3600
    assert len(agent.events) <= MAX_SUMMARY_LINES


def test_agent_to_agent_chatter_runs_without_leaking_secrets_or_stances() -> None:
    from agents.suspect import get_agent_profile, run_inter_agent_chatter

    turns = run_inter_agent_chatter(data_dir=GENERATED_DIR, session_id="peer-chat-test", use_llm=False)
    assert len(turns) >= 4
    for turn in turns:
        assert turn["line"]
        assert turn["mood"] in VALID_MOODS
        for secret_word in ("guilty_evasive", "guilty_excuse", "innocent_defensive", "innocent_cooperative"):
            assert secret_word not in turn["line"]

    profile = get_agent_profile("E007", data_dir=GENERATED_DIR, session_id="peer-chat-test")
    assert "secret" not in profile
    assert "stance" not in profile
    assert profile["employee_id"] == "E007"
    assert profile["mission"]
    assert len(profile["conversations"]) >= 2
    assert len(profile["events"]) > 0


def test_mystery_spy_generation_reshuffle_verify_and_confession() -> None:
    from agents.mystery import (
        MYSTERY_CASE_ID,
        evaluate_mystery_accusation,
        get_mystery_case,
        reshuffle_mystery_case,
        verify_mystery_chain,
    )

    first = get_mystery_case(data_dir=GENERATED_DIR, seed=4242)
    assert first["case_id"] == MYSTERY_CASE_ID
    assert len(first["persons_of_interest"]) == 4
    assert "culprit_id" not in first
    assert verify_mystery_chain(data_dir=GENERATED_DIR)["chain_valid"] is True

    world = get_world(GENERATED_DIR, session_id=MYSTERY_CASE_ID)
    culprit = world._mystery_culprit_id
    assert culprit and culprit != "E001"
    culprit_rows = [row for row in first["timeline"] if row["employee_id"] == culprit]
    assert len(culprit_rows) >= 2

    answer(culprit, f"Explain {culprit_rows[0]['description']}", [], data_dir=GENERATED_DIR, session_id=MYSTERY_CASE_ID)
    reply2 = answer(culprit, f"Explain {culprit_rows[1]['description']}", [], data_dir=GENERATED_DIR, session_id=MYSTERY_CASE_ID)
    assert world.get_agent(culprit).caught is True
    assert reply2["mood"] == "nervous"

    key_ids = [ev["evidence_id"] for ev in first["evidence"] if ev.get("key")]
    score = evaluate_mystery_accusation(culprit, "accuse", key_ids, True, True, data_dir=GENERATED_DIR)
    assert score["outcome"] == "case_solved"
    assert score["score"] == 100

    second = reshuffle_mystery_case(data_dir=GENERATED_DIR)
    assert second["mystery_seed"] != first["mystery_seed"]
    assert get_world(GENERATED_DIR, session_id=MYSTERY_CASE_ID)._mystery_culprit_id != culprit
