# Branch Shield Forensics

Branch Shield Forensics is a digital forensic investigation system built for EXCEPTIONS 2026 ("Branch Wars: Code Edition", Path 1: Corporate Espionage). It ingests the activity logs of a made-up company, Dunder Mifflin (file access, email, USB, printing, logins, network), spots suspicious events (**Identify**), groups them into leak cases, builds a timeline and a tamper-evident evidence chain for each case, and ranks persons of interest with a confidence score and plain-language reasons (**Investigate**). A dashboard shows everything. Story: a rival, PaperPlex, runs "Operation Paper Cut" to steal the client list and price plan before a big bid. All data is synthetic. Persons of interest are leads for a human investigator, never a verdict.

## Team

| Person | Branch | Owns |
|---|---|---|
| Alton | `feat/datagen` | `datagen/`, `data/`, `docs/`, root files, integration |
| Surya | `feat/detect` | `detect/` |
| Bhargav | `feat/investigate` | `investigate/` (engine and API) |
| Advait | `feat/frontend` | `frontend/` |

## Quick start

```
python -m datagen.generate --out data/generated --seed 42
python -m detect.run --data data/generated --out output/alerts.json --eval-out output/eval.json
python -m investigate.build --data data/generated --alerts output/alerts.json --out output/cases.json
uvicorn investigate.api:app --port 8000
cd frontend && npm install && npm run dev      # port 5173
```

Or: `make data`, `make detect`, `make cases`, `make api`, `make all`. The shared data contract is in [docs/CONTRACT.md](docs/CONTRACT.md).
