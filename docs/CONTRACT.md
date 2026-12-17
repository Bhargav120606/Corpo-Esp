## 5. Shared data contract (everyone must follow this exactly)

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
