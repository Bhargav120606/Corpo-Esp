# Branch Shield Forensics - AI Suspect Agents (`agents/`)

Phase 2 and CP2 interactive multi-agent suspect interrogation module. Exposes `agents.suspect.answer(employee_id, question, history, data_dir="data/generated", session_id="default")` and `agents.explain_email(email_row, signals)` for questioning Dunder Mifflin employees and explaining email risk signals using a multi-cloud LLM cascade or the deterministic zero-key offline scripted fallback.

## Architecture (*The Office* Multi-Agent Layer)

- `office_personas.py`: Public *The Office* (US) character profiles, workplace missions, traits, allies/rivals, and office quirks (`_CHARACTER_PROFILES` + department fallbacks).
- `character_agent.py`: Stateful `CharacterAgent` tracking per-employee `mood`, `pressure` (0 to 100), `turns_seen`, `admitted_facts`, phishing context, and bounded `heard_rumors`, plus strictly scoped system prompt assembly.
- `world.py`: Session-scoped `AgentWorld` registry (`get_world`, `reset_world`) managing lazy-created `CharacterAgent` instances, public phishing context from `email_meta.csv`, and `seed_office_chatter()` (public inter-agent rumors with zero secret/stance leakage).
- `email_explainer.py`: Plain-English email explanation helper `explain_email(email_row, signals)` for the Mail app (scripted offline by default, optionally enhanced when an LLM is configured).
- `suspect.py`: Backward-compatible entry point (`answer`, `build_persona_prompt`, `explain_email`) delegating to the active `AgentWorld` session.
- `llm.py`: Multi-cloud lightweight LLM cascade (Tier 1 Azure OpenAI, Tier 2 AWS Bedrock Converse, Tier 3 Anthropic/OpenAI) with 15s timeout, 1 retry, 6-turn window, and `MOOD:` parsing.
- `scripted.py`: Deterministic zero-key offline fallback enforcing stance templates, log-detail matching, office quirk flavor, and a 60-word reply cap.
- `harness.py`: End-to-end evaluation harness (`run_harness`) verifying rumor isolation, cast coverage across all 4 stances, and 3-turn `E007` escalation.

## Environment Variables

Set in a git-ignored `.env` at the repo root. If no provider keys/flags are configured (or any provider errors), the module automatically falls back to zero-key offline scripted mode (`source: "scripted"`):

- **Azure OpenAI (Tier 1)**:
  - `AZURE_OPENAI_API_KEY`: Azure OpenAI API key.
  - `AZURE_OPENAI_ENDPOINT`: Azure OpenAI resource endpoint URL.
  - `AZURE_OPENAI_DEPLOYMENT`: Optional deployment override (defaults to `gpt-4.1-nano`).
  - `AZURE_OPENAI_API_VERSION`: Optional API version override (defaults to `2024-10-21`).
- **AWS Bedrock Converse (Tier 2)**:
  - `USE_AWS_BEDROCK=1`: Enable AWS Bedrock `bedrock-runtime` Converse calls.
  - `AWS_BEDROCK_MODEL`: Optional Bedrock model ID override (defaults to `us.amazon.nova-micro-v1:0`).
  - `AWS_REGION`: Optional AWS region (defaults to `us-east-1`).
- **Direct Anthropic / OpenAI (Tier 3)**:
  - `ANTHROPIC_API_KEY`: Direct Anthropic API key (checked before OpenAI; defaults to `claude-3-5-haiku-latest`).
  - `OPENAI_API_KEY`: Direct OpenAI API key (defaults to `gpt-4o-mini`).
  - `LLM_MODEL`: Optional model override for Tier 3 providers.

## Run Commands

Install dependencies:

```bash
pip install -r agents/requirements.txt
```

Run unit tests (agents + detect):

```bash
pytest agents/tests detect/tests -v
```

Run the multi-agent evaluation harness:

```bash
python -m agents.harness --data data/generated
```

Quick CLI check:

```bash
python -c "from agents.suspect import answer; print(answer('E007', 'Why did you download files at 02:10?', []))"
```
