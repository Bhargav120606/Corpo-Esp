# datagen: synthetic Dunder Mifflin logs

Pure Python 3.11+, standard library only, deterministic for a given seed, runs in about a second.

```
python -m datagen.generate --out data/generated --seed 42     # or: make data
```

Writes `employees.csv`, `file_access.csv`, `emails.csv`, `usb_events.csv`, `print_logs.csv`, `logins.csv`,
`network_logs.csv` and `ground_truth.json` (format: [docs/CONTRACT.md](../docs/CONTRACT.md) section 5.1).
Only evaluation code may read `ground_truth.json`.

## Layout

| File | Purpose |
|---|---|
| `config.py` | roster, folders, dates, the named actors of each scenario |
| `people.py` | per-employee habits (file, email and print volume), devices, IPs |
| `noise.py` | normal behaviour: weekday office hours, light weekend/evening work, nightly backups |
| `cases.py` | planted cases, decoys and harmless oddities |
| `events.py` | event buffer; assigns unique IDs (`f-00001`...) in time order |
| `generate.py` | entry point, CSV writer, sanity checks |

To add a log type: add columns in `events.py`, emit events in `noise.py`/`cases.py`.

## Planted cases (demo material)

| Case | Who | What happens |
|---|---|---|
| **GT-1** resigning sales rep (insider) | E007 Karthik Subramanian (last day 2026-12-06) | 2026-12-03 02:10-02:41: 312 confidential files downloaded from `/sales/clients/` and `/sales/pricing/`. 09:12-09:19: client list, price plan and bid proposal emailed to own personal address. 19:30: client list printed (46 pages). |
| **GT-2** USB copy (insider) | E011 Vikram Deshpande (Finance) | 2026-12-07 19:40: unregistered, never-seen USB inserted; about 1.2 GB (475 files) copied; 48 `/finance/bid-2026/` files copied. |
| **GT-3** stolen account (victim) | E016 Meera Joshi (IT admin) | 2026-12-05 03:00 (victim, phished 4 Dec): 6 failed logins from 185.220.101.47 (Bucharest), then a successful login, then 885 MB sent to `paper-share-drop.example` at 03:20-03:25. |
| **D-1** decoy | E001 Michael Scott (Sales Manager) | 2026-12-02 11:00: 200 confidential files downloaded for the quarterly review. Business hours, expected role, no exfiltration. |
| **D-2** decoy | E027 Divya Menon's device | 2026-12-08 01:xx: nightly backup of 1.5 GB, to the approved backup domain. |

Harmless oddities (should NOT become cases): E012 works until 22:40 on 2026-11-26; E024 emails photos to their
own address (2026-11-20); E004 logs in from a Pune hotel (2026-11-25). Roughly 4% of workdays contain one typo'd login.

Notes: inbound emails put the employee's own work address in `to_address`. The GT-3 logins reuse the admin's
`device_id` (the attacker is remote on that account), so every device maps to an employee.

## Story layer (Phase 2)

Operation Paper Cut: see [docs/STORY.md](../docs/STORY.md). `story.py` writes `data/generated/story.json` (30 characters;
`stance` and `secret` for the 5 involved people, for the AI suspect agent only). Clue emails (PaperPlex recruiter, PaperPlex
"Scranton numbers", phishing and helpdesk-domain connection) are part of each case's `event_ids`, and
`ground_truth.json` carries `story_role` (insider, victim, decoy).

## CP2: mail layer

`mail.py` runs after all CP1 generation with its own RNG (seed * 1000 + 2), so every old row and id stays identical. It appends
61 rows to `emails.csv` (ids continue after the highest existing id) and writes `email_meta.csv` (one row per email, join key
`event_id`). `domains.py` writes `domains.csv`. `story2.py` adds chapter 2 to `story.json`. `ground_truth.json` gains `P-1`,
`P-2`, `P-D1`, `P-D2`, `P-D3`. Details: [docs/CONTRACT.md](../docs/CONTRACT.md) section 6 and [docs/STORY.md](../docs/STORY.md).
Tests: `python -m pytest datagen/tests`.

