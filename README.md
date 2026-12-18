# Branch Shield Forensics

**Branch Shield Forensics** is an end-to-end digital forensics, insider-threat detection, phishing defense, and interactive investigation platform built for **EXCEPTIONS 2026** (*"Branch Wars: Code Edition"*, Path 1: Corporate Espionage — **SDG 9** & **SDG 16**).

Set at a synthetic **Dunder Mifflin** branch against rival **PaperPlex** (*"Operation Paper Cut"*), the platform ingests multi-source activity logs, detects anomalous behavior and phishing campaigns using rules + ML + NLP, correlates alerts into tamper-evident cases, enables multi-agent suspect interrogation, and presents everything inside **ShieldOS** — a retro investigative desktop and walkable pixel office.

> **Core Principle:** All data is synthetic. Persons of interest, confidence scores, and risk signals are **leads for a human investigator, never an automated verdict**. Employees who click phishing links are treated as **victims to support**, not culprits.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Checkpoints & Story Arcs](#checkpoints--story-arcs)
- [Quick Start](#quick-start)
- [Module Breakdown](#module-breakdown)
  - [1. `datagen/` — Synthetic Log & Scenario Generator](#1-datagen--synthetic-log--scenario-generator)
  - [2. `detect/` — Leak & Email Shield Detection](#2-detect--leak--email-shield-detection)
  - [3. `investigate/` — Case Correlation, Evidence Chain & API](#3-investigate--case-correlation-evidence-chain--api)
  - [4. `agents/` — AI Suspects, Mystery Spy & Offline DL](#4-agents--ai-suspects-mystery-spy--offline-dl)
  - [5. `frontend/` — ShieldOS, Classic Dashboard & Story Mode](#5-frontend--shieldos-classic-dashboard--story-mode)
- [HTTP API Reference](#http-api-reference)
- [Configuration & Environment Variables](#configuration--environment-variables)
- [Testing, Evaluation & CI/CD](#testing-evaluation--cicd)
- [Repository Layout](#repository-layout)
- [Team Ownership & Documentation](#team-ownership--documentation)

---

## Architecture Overview

```text
  datagen/                        detect/                         investigate/
  ┌─────────────────────┐         ┌──────────────────────┐        ┌──────────────────────────┐
  │ 30 employees (E001– │  CSVs   │ 6 Leak Rules         │ alerts │ Alert Correlation        │
  │ E030), 30-day logs, ├────────▶│ Isolation Forest     ├───────▶│ Campaign Grouping        │
  │ email_meta, domains,│         │ PyTorch Autoencoder  │  mail  │ POI Confidence Scoring   │
  │ ground_truth, story │         │ Email Shield (Rules  │ scores │ SHA-256 Evidence Chain   │
  └─────────────────────┘         │   + TF-IDF/TextCNN)  │        │ FastAPI Server (:8000)   │
                                  └──────────────────────┘        └────────────┬─────────────┘
                                                                               │ REST / JSON
  agents/                                                         frontend/    ▼
  ┌──────────────────────────────────────────────────────┐        ┌──────────────────────────┐
  │ Persona KB + Fast Reply Engine (~1 ms offline)       │◀──────▶│ React 19 + Vite 8 (:5173)│
  │ Opt-in LLM Cascade (Azure / Bedrock / Anthropic/OAI) │        │ ShieldOS (14 Desktop Apps)│
  │ Mystery Spy Mode + SQLite Store (data/runtime/game.db)│       │ Phaser 3 Pixel Office    │
  │ Offline-Trained DL Models (.npz/.json) + DataReq     │        │ Demo Offline Fallback    │
  └──────────────────────────────────────────────────────┘        └──────────────────────────┘
```

---

## Checkpoints & Story Arcs

1. **Checkpoint 1 — Operation Paper Cut (`#/cutscene` -> `#/os`)**
   Dunder Mifflin loses the Scranton City Schools bid to PaperPlex by one rupee. Logs reveal two insiders, one hacked account-takeover victim, and two high-volume benign decoys:
   - **`GT-1` (Insider):** `E007` Ryan Howard — resigning sales rep; overnight download of 312 confidential files, personal email attachments, 46-page client list print, preceded by a PaperPlex recruiter thread.
   - **`GT-2` (Insider):** `E011` Creed Bratton — finance analyst; copies ~1.2 GB (including `/finance/bid-2026/`) onto an unregistered USB drive after a "Scranton numbers" email.
   - **`GT-3` (Account Takeover Victim):** `E016` Pam Beesly — IT admin; 6 failed logins from Bucharest (`185.220.101.47`), successful takeover, and ~885 MB exfiltrated to `paper-share-drop.example`.
   - **Decoys (`D-1`, `D-2`) & Oddities:** `E001` Michael Scott (business-hours quarterly review download), `E027` Hank Tate (approved 1.5 GB nightly backup), plus normal late work, personal photo mail, and a hotel login.

2. **Checkpoint 2 — The Fake Helpdesk (`#/helpdesk` -> `#/os`)**
   Traces *how* PaperPlex compromised Pam's credentials via **Email Shield** and **Campaigns**:
   - **`P-1` (`CAMP-001`):** 8 fake IT emails (`it-support@dundermifflin-helpdesk.example`, SPF/DKIM fail, link text vs. destination mismatch). Pam (`E016`) and Gabe (`E014`) click; Clark (`E018`) reports it.
   - **`P-2` (`CAMP-002`):** CEO fraud pretending to be Michael Scott (`michael.scott@dundermifflin-corp.example`, reply-to `dundermifflin-ceo.example`) targeting Erin (`E013`), who refuses and reports it.
   - **Decoys (`P-D1`–`P-D3`):** Real IT maintenance notice, StaplerCo newsletter, and a legitimate forward from Michael — all pass SPF/DKIM and link checks (`0/3` false positives).

3. **Checkpoint 3 — Mystery Spy & Inter-Branch Data Request (`#/pam` -> `#/os`)**
   Replayable undercover mode that uniformly assigns a random spy from `E002–E030` (never Michael `E001`), plants 1–2 `innocent_concealing` red herrings, generates persona-driven mailboxes scored live by Email Shield, and adds Pam's **Send Message** inter-branch maze + substitution-cipher challenge (`agents/datareq.py`).

4. **Checkpoint 4 — The Insider Threat & Corporate Vault (`#/vault`)**
   Replayable office mini game (`frontend/src/story/vaultGame.js`, seeded like the CP3 maze). Round 1, *Night Shift Audit* (**Insider threat**): read a night's badge log and flag the 3 real leaks (bulk night download, unregistered USB copy, cross-department access, hijacked login, outside upload) without flagging the 3 innocent look-alikes (approved backup, boss review, ticketed overtime, approved trip); 3 staplers are the lives. Round 2, *Vault Keeper* (**Corporate vault**): fix a role-by-file permission table (two cells too open, two too strict), then Dwight's pen-test tries to break in. Ends with a score out of 1000 and a rank.

---

## Quick Start

### Prerequisites

- **Python** `3.11+` (CI runs Python `3.12`)
- **Node.js** `20.19+` (CI runs Node `20`)

### 1. Install Dependencies

```bash
# Core pipeline, detection, and FastAPI backend
pip install -r requirements.txt

# Optional: AI suspect agents, LLM providers, and simulation/DL tooling
pip install -r agents/requirements.txt

# Frontend dependencies
cd frontend && npm install && cd ..
```

### 2. Generate Data, Run Detection & Build Cases

Using `make`:

```bash
make all        # runs: make data -> make detect -> make cases
make api        # starts FastAPI on http://localhost:8000
make frontend   # starts Vite dev server on http://localhost:5173
```

Or run the commands directly:

```bash
python -m datagen.generate --out data/generated --seed 42
python -m detect.run --data data/generated --out output/alerts.json --eval-out output/eval.json --mail-out output/mail_scores.json
python -m investigate.build --data data/generated --alerts output/alerts.json --out output/cases.json --campaigns-out output/campaigns.json
uvicorn investigate.api:app --port 8000
cd frontend && npm run dev
```

Open `http://localhost:5173` in your browser. If the FastAPI server is offline, the frontend automatically runs in **Demo data** mode using `frontend/public/mock/` and `frontend/src/demo/`.

---

## Module Breakdown

### 1. `datagen/` — Synthetic Log & Scenario Generator

Pure Python standard library generator producing deterministic 30-day enterprise logs (`2026-11-16` to `2026-12-15`, `+05:30`) for 30 employees (`E001–E030`) across `Sales`, `Finance`, `IT`, `HR`, and `Operations`.

- **Outputs (`data/generated/`):** `employees.csv`, `file_access.csv`, `emails.csv`, `email_meta.csv`, `usb_events.csv`, `print_logs.csv`, `logins.csv`, `network_logs.csv`, `domains.csv`, `story.json`, and `ground_truth.json`.
- **Integrity:** Only `detect/evaluate.py` may read `ground_truth.json`. `story.json` holds `stance`/`secret` fields used solely by `agents/`, which `/api/story` strips before returning to clients.
- See [datagen/README.md](datagen/README.md) and [docs/CONTRACT.md](docs/CONTRACT.md).

### 2. `detect/` — Leak & Email Shield Detection

Ingests raw CSVs, aggregates daily per-employee behavioral features (`detect/features.py`), and runs three leak detector families plus CP2 Email Shield:

| Detector | Type | Mechanism |
|---|---|---|
| `rule_after_hours_download` | `rule` | `>= 50` confidential file downloads during `22:00–06:00` |
| `rule_external_confidential_email` | `rule` | Outbound attachment to external/personal email after confidential access |
| `rule_usb_confidential_copy` | `rule` | Unregistered USB copy `> 200 MB` |
| `rule_after_hours_print` | `rule` | `>= 30` confidential pages printed during `19:00–06:00` |
| `rule_exfil_network` | `rule` | `> 500 MB` outbound network transfer to non-approved domain |
| `rule_suspicious_login` | `rule` | `>= 3` failed logins followed by success from new IP/location |
| `ml_isolation_forest` | `isolation_forest` | Top `1.5%` anomaly score (`n_estimators=200`, `seed=42`) with z-score explanations |
| `ml_autoencoder` | `autoencoder` | PyTorch CPU autoencoder (`11-16-6-16-11`), trained on lowest `90%` normal days, top `1.5%` MSE |
| `email_shield` | `email_shield` | Blends 9 transparent email rules (`0.7`) + text classifier (`0.3`: TF-IDF Logistic Regression / TextCNN) |

Alerts overlapping between rules and ML models are promoted to `critical`. Current `seed=42` evaluation (`output/eval.json`): `3/3` leak cases detected (`1.0` precision/recall, `0/2` decoys flagged) and `1.0` mail phishing recall (`0/3` mail decoys flagged).

See [detect/README.md](detect/README.md).

### 3. `investigate/` — Case Correlation, Evidence Chain & API

Correlates alerts into cases, links phishing campaigns, ranks persons of interest, builds tamper-evident evidence chains, and serves the FastAPI backend:

- **POI Confidence (`investigate/scoring.py`):** Combines max weighted alert score (`critical=1.00`, `high=0.85`, `medium=0.65`, `low=0.45`), multi-channel bonus (up to `+0.30`), recent resignation bonus (`+0.15`), after-hours bonus (`+0.10`), single low-alert penalty (`-0.20`), and account-takeover penalty (`-0.25`), clamped to `[0.0, 1.0]`.
- **Tamper-Evident Evidence Chain (`investigate/evidence.py`):** Orders raw CSV rows by `(timestamp, event_id)` and computes `sha256 = SHA-256(prev_hash + canonical_json(raw_row))` starting from 64 zeros (`"0" * 64`). Recomputed from raw CSVs by `GET /api/cases/{case_id}/verify`.
- **Campaigns & Containment (`investigate/campaigns.py`):** Groups phishing/impersonation emails into `CAMP-001`, `CAMP-002`, etc., and persists quarantine/warning state to `output/quarantine.json` and `output/warnings.json`.
- **Accusation Scoring (`investigate/accuse.py`):** Evaluates final calls across verdict (`40`), evidence (`25`, or `40` when no campaigns apply), verified chain (`10`), interviewed (`10`), and containment (`15`).
- **Auth & Notes (`investigate/auth.py`, `investigate/comments.py`):** Supports multi-submitter login/registration and authenticated case notes.

See [investigate/README.md](investigate/README.md).

### 4. `agents/` — AI Suspects, Mystery Spy & Offline DL

Powers suspect interrogation, office peer chatter, Mystery Spy generation, and inter-branch cipher tasks:

- **Sub-Millisecond Offline Engine (`fastreply.py`, `persona_kb.py`, `scripted.py`):** All 30 *The Office* characters have distinct voice tics, role lines, cover styles, blame targets, and keyword-indexed facts (~1 ms p95 latency). Guilty suspects deflect until confronted with two real log details.
- **Opt-In Multi-Cloud LLM Cascade (`llm.py`):** Disabled by default (`AGENT_LLM_MODE=off`). When `AGENT_LLM_MODE=on`, queries Azure OpenAI -> AWS Bedrock Converse -> Anthropic/OpenAI within `AGENT_LLM_BUDGET_MS` (default `1200` ms) and falls back cleanly to the fast engine on timeout or missing keys.
- **Mystery Spy & SQLite Persistence (`mystery.py`, `mystery_mail.py`, `store.py`):** Uniformly picks a spy from `E002–E030`, builds seeded persona-driven mail scored by Email Shield, supports `easy|normal|hard|auto` difficulty, and stores sessions, mails, async transcripts, and outcomes in `data/runtime/game.db` (simulations use `data/runtime/sim.db`).
- **Offline-Trained DL (`agents/dl/`):** PyTorch trains 4 components offline and exports `.npz`/`.json` weights to `agents/dl/models/` only when they beat baselines — runtime inference uses NumPy only:
  - `intent.py`: Wide-and-deep MLP over 10 interrogation intents.
  - `mail_cnn.py`: TextCNN blended into Email Shield via `detect.mail_ml.load_best_classifier`.
  - `mailgen.py`: Control-token GRU generating validated phrase pools (`phrase_pool.json`) for Mystery Spy emails.
  - `difficulty.py`: Structural-feature MLP predicting session difficulty.
- **Inter-Branch Data Request (`datareq.py`):** Seeded (`mulberry32`) multi-step branch request and substitution cipher matching `frontend/src/story/datareq.js`.

See [agents/README.md](agents/README.md).

### 5. `frontend/` — ShieldOS, Classic Dashboard & Story Mode

Built with **React 19**, **Vite 8**, **Phaser 3**, and bundled fonts (`@fontsource/ibm-plex-mono`, `@fontsource/press-start-2p`) for offline resilience.

- **ShieldOS (`#/os`) Desktop Apps (`frontend/src/os/apps/registry.js`):**
  - `HTML Viewer` (`html`), `Mail` (`mail`), `Send Message` (`sendmsg`), `Thor Browser` (`thor`, including **Thor Shield** Header Lab, Password & Breach Lab, Phish Quiz, QR Scanner with `jsqr`/`qrcode`, Security Log, and a Vite-proxied Bing search middleware in `thor-search-proxy.js`), `Campaigns` (`campaigns`), `Case Files` (`cases`), `Evidence Locker` (`locker`), `Replay` (`replay`), `Pixel Office` (`office`), `Video Call` (`interview`), `Security Center` (`security`), `ScanOS` (`scanos`), `Terminal` (`terminal`), and `Notepad` (`notepad`).
- **Classic & Story Routes:** `#/start`, `#/cutscene`, `#/intro`, `#/helpdesk`, `#/pam`, `#/vault`, `#/logs`, `#/office`, `#/replay/{id}`, `#/interview/{caseId}/{empId}`, `#/character/{id}`, `#/overview`, `#/cases`, `#/cases/{id}`, `#/alerts`.
- **Automatic Live/Demo Switching:** Probes `GET /api/health` (2s timeout) and switches seamlessly between the live backend and mock files in `frontend/public/mock/`.

See [frontend/README.md](frontend/README.md).

---

## HTTP API Reference

Served by `uvicorn investigate.api:app --port 8000` (CORS enabled for all origins):

| Group | Endpoints |
|---|---|
| **Core & Pipeline** | `GET /api/health`, `GET /api/alerts`, `GET /api/eval`, `POST /api/run` |
| **Cases & Evidence** | `GET /api/cases`, `GET /api/cases/{case_id}`, `GET /api/cases/{case_id}/report`, `GET /api/cases/{case_id}/verify`, `POST /api/cases/{case_id}/accuse` |
| **Email Shield & Campaigns** | `GET /api/mail`, `GET /api/mail/{event_id}/inspect`, `GET /api/campaigns`, `GET /api/campaigns/{id}`, `POST /api/campaigns/{id}/quarantine`, `POST /api/campaigns/{id}/warn` |
| **Auth & Case Notes** | `GET /api/auth/submitters`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `GET /api/cases/{case_id}/comments`, `POST /api/cases/{case_id}/comments`, `DELETE /api/cases/{case_id}/comments/{comment_id}` |
| **Story & AI Agents** | `GET /api/story`, `POST /api/cases/{case_id}/interrogate`, `GET /api/agents/thoughts`, `GET /api/agents/conversations`, `POST /api/agents/converse`, `GET /api/agents/{employee_id}/profile` |
| **Mystery Spy & DataReq** | `GET /api/mystery`, `GET /api/mystery/mail`, `GET /api/mystery/mail/{event_id}/inspect`, `GET /api/mystery/history`, `POST /api/mystery/reshuffle`, `POST /api/mystery/datareq/start`, `POST /api/mystery/datareq/send`, `GET /api/mystery/datareq/inbox`, `GET /api/mystery/datareq/chart`, `POST /api/mystery/datareq/answer` |

---

## Configuration & Environment Variables

### Backend & Agents (root `.env`)

All LLM and database settings are optional; by default the platform runs 100% offline.

- `CORPO_DATA_DIR` / `CORPO_OUTPUT_DIR`: Override default `data/generated` and `output` paths in the API.
- `GAME_DB_PATH`: SQLite path for Mystery Spy state (default `data/runtime/game.db`; `:memory:` in tests; `off` disables persistence).
- `AGENT_LLM_MODE`: `off` (default, ~1 ms fast engine) or `on` (enables LLM cascade).
- `AGENT_LLM_BUDGET_MS`: Hard per-reply deadline in ms before falling back to the fast engine (default `1200`).
- **Tier 1 (Azure OpenAI):** `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_DEPLOYMENT` (default `gpt-4.1-nano`), `AZURE_OPENAI_API_VERSION` (default `2024-10-21`).
- **Tier 2 (AWS Bedrock Converse):** `USE_AWS_BEDROCK=1`, `AWS_BEDROCK_MODEL` (default `us.amazon.nova-micro-v1:0`), `AWS_REGION` (default `us-east-1`).
- **Tier 3 (Direct Anthropic / OpenAI):** `ANTHROPIC_API_KEY` (default `claude-3-5-haiku-latest`), `OPENAI_API_KEY` (default `gpt-4o-mini`), `LLM_MODEL`.

### Frontend (`frontend/.env`)

Copy `frontend/.env.example` to `frontend/.env` to customize the backend host:

```env
VITE_API_URL=http://localhost:8000
```

---

## Testing, Evaluation & CI/CD

```bash
# Python unit & integration tests
python -m pytest datagen/tests detect/tests investigate/tests agents/tests -v

# Frontend tests, mock regeneration, and production build
cd frontend
npm test
npm run mock
npm run build
cd ..

# Agent harness & combinatorial simulation (writes output/agent_eval/report.json)
python -m agents.harness --data data/generated
python -m agents.sim.run --tier all --quick

# Retrain offline DL models (writes to agents/dl/models/ only if beating baselines)
python -m agents.dl.train --all
```

GitHub Actions (`.github/workflows/ci-cd.yml`) runs on pushes and PRs to `main`:
1. **`python-pipeline-and-tests`** (Python 3.12): Runs `pytest detect/tests investigate/tests`, executes the full `datagen -> detect -> investigate` pipeline with `--seed 42`, and asserts non-empty alerts/cases and `recall == 1.0`.
2. **`frontend-checks`** (Node 20): Runs `npm ci`, `npm test`, and `npm run build` in `frontend/`.
3. **`cd-package`** (`main` only): Final release readiness gate after both jobs pass.

---

## Repository Layout

```text
Corpo-Esp/
├── .github/workflows/ci-cd.yml   # GitHub Actions CI/CD pipeline
├── Makefile                      # Pipeline & server task shortcuts
├── requirements.txt              # Aggregate Python requirements (detect + investigate + dotenv)
├── docs/
│   ├── CONTRACT.md               # Shared v3 (CP1 + CP2) data & API contract
│   ├── DEMO.md                   # 4-minute CP1 + CP2 demo walkthrough
│   └── STORY.md                  # Operation Paper Cut & Chapter 2 story bible
├── datagen/                      # Deterministic synthetic log & story generator
├── detect/                       # Rule, Isolation Forest, Autoencoder & Email Shield detectors
├── investigate/                  # Correlation, POI scoring, SHA-256 chain & FastAPI server
├── agents/                       # Persona KB, fast reply engine, LLM cascade, Mystery Spy, DL & sim
├── frontend/                     # React + Vite + Phaser 3 ShieldOS & classic dashboard
├── data/
│   ├── generated/                # Generated CSVs, ground_truth.json, story.json
│   └── runtime/                  # Runtime SQLite databases (game.db, sim.db)
└── output/                       # Generated alerts, cases, campaigns, eval, mail_scores, reports
```

---

## Team Ownership & Documentation

| Contributor | Focus | Owns |
|---|---|---|
| **Alton** | Data & Narrative | `datagen/`, `data/generated/`, `docs/`, root files, merges |
| **Surya** | Detection & AI Agents | `detect/`, `agents/` |
| **Bhargav** | Investigation & API | `investigate/`, generated `output/` files |
| **Advait** | Dashboard & ShieldOS | `frontend/` |

Further reading:
- [docs/CONTRACT.md](docs/CONTRACT.md) — Shared data schemas and API contract
- [docs/STORY.md](docs/STORY.md) — *Operation Paper Cut* & Chapter 2 story bible
- [docs/DEMO.md](docs/DEMO.md) — 4-minute live demo script
- [datagen/README.md](datagen/README.md) · [detect/README.md](detect/README.md) · [investigate/README.md](investigate/README.md) · [agents/README.md](agents/README.md) · [frontend/README.md](frontend/README.md)
