# Branch Shield Forensics — AI Suspect Agents (`agents/`)

Phase 2 interactive suspect interrogation module. Exposes `agents.suspect.answer(employee_id, question, history, data_dir="data/generated")` for questioning fictional employees using either a live LLM or the deterministic offline scripted fallback.

## Environment Variables

Set in a git-ignored `.env` at the repo root (optional — without keys, `source: "scripted"` is used automatically):

- `ANTHROPIC_API_KEY`: Anthropic API key (checked first).
- `OPENAI_API_KEY`: OpenAI API key (used if `ANTHROPIC_API_KEY` is unset).
- `LLM_MODEL`: Optional model override (defaults to `claude-3-5-haiku-latest` for Anthropic, `gpt-4o-mini` for OpenAI).

## Run Commands

Install dependencies:

```bash
pip install -r agents/requirements.txt
```

Run tests:

```bash
pytest agents/tests -v
```

Quick CLI check:

```bash
python -c "from agents.suspect import answer; print(answer('E007', 'Why did you download files at 02:10?', []))"
```
