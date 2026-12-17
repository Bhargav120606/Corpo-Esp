# Branch Shield Forensics - Investigate (`investigate/`)

Correlation, timeline reconstruction, person-of-interest scoring, tamper-evident SHA-256 evidence chaining, Markdown reporting, and HTTP API.

## Setup

```bash
pip install -r investigate/requirements.txt
```

## Run Commands

Build `output/cases.json` and `output/campaigns.json` from generated CSVs, `output/alerts.json`, and optional `output/mail_scores.json`:

```bash
python -m investigate.build --data data/generated --alerts output/alerts.json --out output/cases.json --campaigns-out output/campaigns.json
```

Start the FastAPI server on port 8000:

```bash
uvicorn investigate.api:app --port 8000
```

Run the test suite:

```bash
pytest investigate/tests
```

## API Endpoints

- `GET /api/health` — service health check
- `GET /api/alerts` — list of alerts from `output/alerts.json`
- `GET /api/cases` — case summaries (`case_id`, `title`, `severity`, `status`, `top_person`, `alert_count`, `first_seen`, `last_seen`)
- `GET /api/cases/{case_id}` — full case detail
- `GET /api/cases/{case_id}/report` — Markdown investigation report (`text/markdown`)
- `GET /api/cases/{case_id}/verify` — recomputes the SHA-256 evidence chain from raw CSVs
- `GET /api/eval` — evaluation metrics from `output/eval.json`
- `POST /api/run` — runs `detect.run` then `investigate.build` and returns alert/case counts
- `GET /api/mail?employee_id=&verdict=` - list emails joined with metadata and `mail_scores.json`
- `GET /api/mail/{event_id}/inspect` - full email headers, link mismatch, signals, domain info, and linked campaigns/cases
- `GET /api/campaigns` and `GET /api/campaigns/{id}` - list or inspect phishing and impersonation campaigns
- `POST /api/campaigns/{id}/quarantine` - idempotently quarantine a campaign (persisted to `output/quarantine.json`)
- `POST /api/campaigns/{id}/warn` - record awareness warnings for campaign recipients (persisted to `output/warnings.json`)
- `GET /api/story` - returns `data/generated/story.json` with `stance` and `secret` stripped (`{}` if missing)
- `POST /api/cases/{case_id}/interrogate` - forwards suspect questioning to `agents.suspect.answer` (returns `501` if not installed)
- `POST /api/cases/{case_id}/accuse` - scores the investigator's final call (verdict 40, evidence 25 or 40 if no campaigns, chain 10, interviewed 10, contained 15)

## Scoring Formula (`investigate/scoring.py`)

For each employee in a case:

1. **Base score:** `max(alert.score * severity_weight)` where `critical=1.00`, `high=0.85`, `medium=0.65`, `low=0.45`.
2. **Multi-channel bonus:** `+0.10` per additional distinct log source beyond the first (capped at `+0.30`).
3. **Resignation bonus:** `+0.15` if the employee resigned within 14 days of the case window.
4. **After-hours bonus:** `+0.10` if more than half of alert-linked events occurred outside `09:00–18:00` or on a weekend.
5. **Single low-alert penalty:** `-0.20` if the case has only a single `low` severity alert.
6. **Account takeover penalty:** `-0.25` when `case_type == "possible_account_takeover"`.
7. Clamped to `[0.0, 1.0]`. All scores are investigative leads for human review, never a verdict.

## Tamper-Evident Evidence Chain (`investigate/evidence.py`)

Alert-referenced events are ordered by `(timestamp, event_id)` and chained with:

```text
sha256 = SHA-256(prev_hash + canonical_json(raw_row))
```

where `prev_hash` starts at 64 zeros (`"0" * 64`) and `canonical_json` is UTF-8 JSON with sorted keys and no whitespace. `verify_chain` recomputes every hash directly from the raw CSV rows.
