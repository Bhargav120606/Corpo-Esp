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

## Fast engine, persona KB and Mystery Spy simulation

- `persona_kb.py`: knowledge base for all 30 employees built from the character briefs and the cutscene script: voice tic, role line, spy motive, an unrelated red-herring secret, cover style, blame targets, and keyword-indexed facts the character really knows.
- `fastreply.py`: millisecond reply engine (no model call). When a character has no direct answer it improvises from the investigator's own words plus what it knows (intents: whereabouts, "who do you think", coworkers, small talk, topics, lore). It never invents log filenames or times.
- Mystery Spy: the spy is uniform over E002-E030 (never Michael). POI confidence, reasons, event counts and position carry no guilt signal. 1-2 decoys get `innocent_concealing` (hide an unrelated secret, same nervous tone as the spy). Spy and red herrings differ only through log contradictions: the spy's alibi conflicts with the timeline and cracks after two real log confrontations.
- Latency: replies come from the fast engine (p95 about 1 ms). The LLM is opt-in: `AGENT_LLM_MODE=on` tries the configured model first with a hard `AGENT_LLM_BUDGET_MS` deadline (default 1200), then falls back to the fast engine.

Evaluate (writes `output/agent_eval/report.json`):

```bash
python -m agents.sim.run --tier all            # exhaustive (~95k sessions) + battery + detective + live
python -m agents.sim.run --tier all --quick    # fast pass
python -m agents.harness --sim quick
```

## Environment Variables

- `AGENT_LLM_MODE` (`off` default, `on`) and `AGENT_LLM_BUDGET_MS`: see above. All provider keys below are only used when `AGENT_LLM_MODE=on`.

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

## Persona-driven Mystery Spy mail

`agents/mystery_mail.py` generates each session's mail from who the character is and the role they play:

| Role | Mail |
| --- | --- |
| Spy | 2-4 outbound mails from a personal address, worded in their cover style (`persona.cover`); exactly one is sent inside the leak window and names the leaked file |
| Concealing red herring | 2-4 equally suspicious mails about their own unrelated secret (`persona.secret_kw`), never in the leak window |
| Other decoys / bystanders | ordinary work mail, one urgent-but-real notice, an occasional job-hunt mail to the rival |
| Random victims | 1-2 look-alike-domain phish per session |

Everything is seeded (`seed` -> same mails) and re-randomised on `POST /api/mystery/reshuffle`. Mail is scored by the real Email Shield
(`detect.mail_shield.score_emails`, shared TF-IDF model), so risk, verdict and signals are genuine. Roles live server-side only.

- API: `GET /api/mystery/mail` and `GET /api/mystery/mail/{id}/inspect` (same shapes as `/api/mail`).
- Characters answer mail questions from their own mail events (`fastreply.mail_line`): innocents describe a real mail, the spy and
  concealers deflect in their cover style. Concealers admit only their own secret under pressure, never the leak.
- The Mail app switches to this mailbox while a Mystery Spy case is the active one (`frontend/src/os/mysteryMode.js`).

Evaluation: `python -m agents.sim.run --tier mail` (mail-only bot must stay near chance, leak-window bot must solve). The exhaustive
tier also checks mail count, E001 never sends, no private keys, and that the newest mail is not the spy's too often.

## Deep learning and persistence

Torch is used for **training only**; every runtime path is numpy, a pre-built pool, or SQLite, so replies stay in milliseconds and
everything falls back to the earlier rule/template behaviour if weights are missing. Reproduce: `python -m agents.dl.train --all`
(or `--only intent|mail|mailgen|difficulty`). A model is written to `agents/dl/models/` only if it beats its baseline.

| Component | Model | Baseline it must beat | Used by |
| --- | --- | --- | --- |
| `dl/intent.py` | wide-and-deep: hashed EmbeddingBag + keyword flags, MLP over 10 intents | keyword routing, on held-out cores and a hand-written paraphrase set | `fastreply.improvise` (about 0.2 ms) |
| `dl/mail_cnn.py` | TextCNN (benign / phishing / impersonation / exfil), averaged with TF-IDF | TF-IDF alone, on paraphrases and unseen mystery seeds | Email Shield text signal (`detect.mail_ml.load_best_classifier`) |
| `dl/mailgen.py` | control-token GRU language model, used offline; validated phrase pool | template banks (distinct bigrams, validators, compositional hold-out) | `mystery_mail._text` (about half of all bodies) |
| `dl/difficulty.py` | MLP on structural features predicting measured difficulty | predicting the mean | `reshuffle_mystery_case(difficulty=...)` |

Difficulty: `POST /api/mystery/reshuffle?difficulty=easy|normal|hard|auto|0.0-1.0`. The spy is still drawn uniformly (E002-E030, never
E001); difficulty only chooses among that spy's candidate decoys, seeds and methods. `auto` uses recent win rate from the database.

### SQLite (`agents/store.py`)
`GAME_DB_PATH` (default `data/runtime/game.db`, gitignored; `:memory:` in tests; `off` disables). Tables: `sessions`, `mails`,
`transcripts` (async writes, never on the reply path), `outcomes`, `eval_runs`, `model_runs`, `phrases`, `difficulty_samples`.
Sessions survive restarts: the builder is deterministic, and if the phrase pool was retrained since a session was saved its mails are
restored from the stored rows so the player sees exactly what they saw. `GET /api/mystery/history` lists past sessions and names the
spy only once a case has an outcome. Simulations use `data/runtime/sim.db`, never the player's database.

Evaluate: `python -m agents.sim.run --tier dl` (intent, mail, generator, difficulty gates plus measured easy-vs-hard difficulty).
