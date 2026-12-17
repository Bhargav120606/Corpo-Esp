## 5. Shared data contract (everyone must follow this exactly)

Version 3 (CP2). Sections 5.1 to 5.6 are the CP1 contract and stay valid. Section 6 adds the CP2 phishing layer. Everything in v3 is additive: old files keep their exact columns.

Timestamps are ISO 8601 with offset, for example `2026-12-03T02:14:09+05:30`. Data covers 2026-11-16 to 2026-12-15.

### 5.1 Raw data files (in `data/generated/`, produced by Alton)

CSV, UTF-8, header row, comma separated.

- `employees.csv`: `employee_id, name, department, role, device_id, personal_email, status, resignation_date`
  - `employee_id` like `E001`; `device_id` like `D001`; `department` in {Sales, Finance, IT, HR, Operations}; `status` in {active, resigned}; `resignation_date` empty unless resigned.
- `file_access.csv`: `event_id, timestamp, employee_id, device_id, file_path, sensitivity, action, size_kb`
  - `sensitivity` in {public, internal, confidential}; `action` in {open, download, copy, delete}.
- `emails.csv`: `event_id, timestamp, employee_id, direction, to_address, subject, body_snippet, attachment_name, attachment_size_kb`
  - `direction` in {outbound, inbound}.
- `usb_events.csv`: `event_id, timestamp, employee_id, device_id, usb_serial, action, files_copied, size_mb, registered`
  - `action` in {insert, copy}; `registered` is true or false (is the USB company-approved).
- `print_logs.csv`: `event_id, timestamp, employee_id, document_name, pages, sensitivity`
- `logins.csv`: `event_id, timestamp, employee_id, device_id, ip, success, location`
  - `success` is true or false.
- `network_logs.csv`: `event_id, timestamp, device_id, src_ip, dst_ip, dst_domain, bytes_out, protocol, port`
- `ground_truth.json`: list of `{ "case_id": "GT-1", "is_decoy": false, "culprit_employee_id": "E007", "method": "...", "event_ids": ["f-00123", "..."], "description": "..." }`. Decoys have `is_decoy: true` and `culprit_employee_id: null`. Only evaluation code may read this file. Detection and investigation code must never read it.

Event ID prefixes: `f-` file, `e-` email, `u-` usb, `p-` print, `l-` login, `n-` network, followed by a 5-digit number, unique across the whole dataset.

### 5.2 `output/alerts.json` (produced by Surya)

A JSON list:

```json
{
  "alert_id": "A-0001",
  "detector": "rule_after_hours_download",
  "detector_type": "rule",
  "severity": "high",
  "score": 0.87,
  "employee_id": "E007",
  "event_ids": ["f-00123", "f-00124"],
  "first_seen": "2026-12-03T02:10:00+05:30",
  "last_seen": "2026-12-03T02:41:00+05:30",
  "title": "312 confidential files downloaded between 02:10 and 02:41",
  "explanation": "Employee E007 downloaded 312 confidential files outside working hours, 40 times their usual daily volume."
}
```

`detector_type` in {rule, isolation_forest, autoencoder}. `severity` in {low, medium, high, critical}. `score` is between 0 and 1. `employee_id` is never null (map a device to its employee using `employees.csv`).

### 5.3 `output/eval.json` (produced by Surya)

```json
{
  "cases_total": 3,
  "cases_detected": 3,
  "decoys_total": 2,
  "decoys_flagged": 0,
  "precision": 0.9,
  "recall": 1.0,
  "by_detector": { "rule": { "alerts": 12 }, "isolation_forest": { "alerts": 5 }, "autoencoder": { "alerts": 4 } }
}
```

### 5.4 `output/cases.json` (produced by Bhargav)

A JSON list of full cases:

```json
{
  "case_id": "CASE-001",
  "title": "Bulk after-hours download and external email by E007",
  "severity": "critical",
  "status": "open",
  "summary": "Plain-language summary of what happened.",
  "first_seen": "2026-12-03T02:10:00+05:30",
  "last_seen": "2026-12-03T09:20:00+05:30",
  "persons_of_interest": [
    {
      "employee_id": "E007",
      "name": "Name Surname",
      "confidence": 0.91,
      "reasons": ["Downloaded 312 confidential files at 02:10", "Emailed 3 attachments to a personal address", "Resigned 4 days later"],
      "note": "Lead for human review, not a verdict."
    }
  ],
  "alert_ids": ["A-0001", "A-0007"],
  "timeline": [
    { "timestamp": "2026-12-03T02:10:00+05:30", "source": "file_access", "event_id": "f-00123", "employee_id": "E007", "description": "Downloaded /sales/clients/list.xlsx (confidential, 2.1 MB)" }
  ],
  "evidence": [
    { "evidence_id": "EV-001", "event_id": "f-00123", "source": "file_access", "sha256": "<hex>", "prev_hash": "<hex or 64 zeros>", "summary": "Download of confidential file" }
  ]
}
```

`source` in {file_access, email, usb, print, login, network}. Evidence hash rule: `sha256 = SHA-256( prev_hash + canonical_json(raw_row) )`, where `canonical_json` is the raw CSV row as a dict, JSON-encoded with sorted keys and no spaces, UTF-8. The first item uses `prev_hash` of 64 zeros. Evidence is ordered by timestamp.

### 5.5 HTTP API (served by Bhargav, port 8000, CORS open to all origins)

- `GET /api/health` returns `{"status":"ok"}`
- `GET /api/alerts` returns the alerts list
- `GET /api/cases` returns case summaries: `case_id, title, severity, status, top_person {employee_id, name, confidence}, alert_count, first_seen, last_seen`
- `GET /api/cases/{case_id}` returns the full case
- `GET /api/cases/{case_id}/report` returns a Markdown investigation report (`text/markdown`)
- `GET /api/cases/{case_id}/verify` returns `{"case_id": "...", "chain_valid": true, "checked": 12}` after recomputing the hash chain from raw CSVs
- `GET /api/eval` returns `eval.json`
- `POST /api/run` runs detection then investigation again and returns `{"alerts": 21, "cases": 3}`

### 5.6 Run commands (Alton wires these into the Makefile)

```
python -m datagen.generate --out data/generated --seed 42
python -m detect.run --data data/generated --out output/alerts.json --eval-out output/eval.json
python -m investigate.build --data data/generated --alerts output/alerts.json --out output/cases.json
uvicorn investigate.api:app --port 8000
cd frontend && npm install && npm run dev      # port 5173
```

`make data`, `make detect`, `make cases`, `make api`, `make all` run these in order.

## 6. CP2 additions (data contract v3): phishing and impersonation

Company domain: `dundermifflin.example`. Employee address pattern: `firstname.lastname@dundermifflin.example`. Seed 42 gives identical files.

### 6.1 New data files (produced by Alton)

- `email_meta.csv`: one row per row of `emails.csv`, same `event_id` (join key).
  Columns: `event_id, from_address, display_name, reply_to, link_text, link_url, spf, dkim, clicked, clicked_at, reported`
  - `spf`, `dkim` in {pass, fail, none}. `clicked`, `reported` are 0 or 1. `clicked_at` is an ISO timestamp with +05:30, or empty.
  - Outbound rows: `from_address` is the employee's company address. Inbound rows: `from_address` is parsed from the `From x:` text at the start of `body_snippet`.
  - Click events exist only here (there is no click row anywhere else).
- `domains.csv`: `domain, registered_date, registrar, note_public`. `note_public` is what an investigator could look up. It never says "malicious".
- `emails.csv` keeps its columns. 61 rows were appended after the CP1 rows (ids `e-22726` and up, old ids unchanged): 7 campaign mails, 1 CEO fraud mail, 3 decoys, 50 normal mails.
- `ground_truth.json` (only `detect/evaluate.py` may read it) gains entries `P-1`, `P-2`, `P-D1`, `P-D2`, `P-D3`. Phishing entries add `email_event_ids`, `clicked_employee_ids`, `reported_employee_ids`.
- `story.json` gains `chapter_2` (title, question, beats, clues), `campaign` and `ceo_fraud` blocks. `stance` and `secret` stay private (E014 gains one for the AI suspect agent).

### 6.2 Facts planted in the data

| Id | What | Who |
|---|---|---|
| P-1 campaign | 8 mails, subject "Your password expires today, verify now", from `it-support@dundermifflin-helpdesk.example`, display name "IT Support", SPF fail, DKIM fail. Link text `https://portal.dundermifflin.example/verify`, real url `https://portal.dundermifflin-helpdesk.example/verify`. 7 new mails on 4 Dec 09:01 to 09:24; the 8th is the existing CP1 mail `e-15523` to E016 (kept at its CP1 time 15:12, not duplicated). | recipients E016, E014, E018, E003, E009, E020, E024, E029 |
| P-1 clicks | E016 clicks at 15:14 (matches the CP1 network log), E014 clicks at about 09:32 | clickers are victims |
| P-1 report | E018 reports it | reporter |
| P-2 CEO fraud | 8 Dec 10:20, display name "Michael Scott", from `michael.scott@dundermifflin-corp.example`, reply-to `michael.scott@dundermifflin-ceo.example`, SPF and DKIM fail, urgent request for the Scranton bid file. Reported, not answered. | recipient E013 |
| P-D1 decoy | real IT maintenance notice from `it-support@dundermifflin.example`, urgent wording, SPF and DKIM pass, matching link | E022 |
| P-D2 decoy | StaplerCo newsletter, "Limited time offer", SPF and DKIM pass, matching link | E025 |
| P-D3 decoy | forward from `michael.scott@dundermifflin.example`, display name "Mike (Regional Manager)", SPF and DKIM pass | E010 |

Look-alike domains: `dundermifflin-helpdesk.example` registered 1 Dec 2026, `dundermifflin-corp.example` and `dundermifflin-ceo.example` registered 5 Dec 2026, each 3 days before first use (a domain cannot be used before it exists). They share registrar and name servers with `paperplex.example`. This is a story clue, not proof.

### 6.3 Detector output `output/mail_scores.json` (Surya)

Array, one object per email event: `{"event_id","risk" (0 to 1),"verdict" (safe|suspicious|phishing|impersonation),"signals":[{"name","weight","detail"}]}`. Signal weights add up to roughly the risk (capped at 1).

### 6.4 Alerts (Surya)

Phishing and impersonation findings are also written to `output/alerts.json` with the same fields as section 5.2 plus `category` ("phishing" or "impersonation"), `signals`, `detector_type: "email_shield"`. `employee_id` is the recipient. A missing `category` means "leak".

### 6.5 `output/campaigns.json` (Bhargav)

Array of `{campaign_id, kind (phishing_campaign|impersonation), sender, sender_domain, subject, first_seen, risk, recipients[{employee_id, clicked, reported, event_id}], stats{sent, clicked, reported}, linked_case_ids, domain_info{registered_date, note_public}, quarantined}`. `CAMP-001` is the phishing campaign, `CAMP-002` the CEO fraud.

### 6.6 API additions (Bhargav, port 8000)

- `GET /api/mail?employee_id=&verdict=`, `GET /api/mail/{event_id}/inspect`
- `GET /api/campaigns`, `GET /api/campaigns/{id}`, `POST /api/campaigns/{id}/quarantine` (idempotent, persisted to `output/quarantine.json`), `POST /api/campaigns/{id}/warn` body `{"employee_ids":[...]}` (persisted to `output/warnings.json`)
- Cases gain `campaign_ids`. Phishing events appear in timelines with `source: "email"` and `kind` in {phishing_email, phishing_click, report}.
- `POST /api/cases/{id}/accuse` scoring: verdict 40, evidence 25, verified chain 10, interviewed 10, contained 15 (only if every linked campaign is quarantined). Response adds `contained` and `breakdown`.
- An endpoint that cannot work yet returns 200 with an empty list, never a 500.

### 6.7 Run order

`make data`, then `make detect` (alerts, eval, mail_scores), then `make cases` (cases, campaigns). Eval reports CP2 stats: phishing recall 1.0 on P-1 and P-2, decoys flagged 0 of 3.

Core principle: the system never says someone is a spy or at fault. A person who clicked is a victim to support. Output is leads for a human.
