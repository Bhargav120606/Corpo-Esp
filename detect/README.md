# Branch Shield Forensics - `detect` (Identify)

Leak and email phishing detection module for Branch Shield Forensics (Surya / `feat/cp2-detect`).
Ingests synthetic activity logs, extracts daily per-employee behavioral features, runs transparent rule-based leak detectors, Isolation Forest, a PyTorch CPU Autoencoder, and CP2 email phishing/impersonation detection (`email_shield`), and outputs ranked alerts, per-email scores, and evaluation metrics.

## Setup

```bash
pip install -r detect/requirements.txt
```

## Run commands

Run all detectors on generated data and produce `output/alerts.json`, `output/mail_scores.json`, `output/eval.json`, and `output/model_report.json`:

```bash
python -m detect.run --data data/generated --out output/alerts.json --eval-out output/eval.json --mail-out output/mail_scores.json
```

Run unit tests on sample data:

```bash
pytest detect/tests -v
```

## Detectors and Thresholds

| Detector | Type | Key Threshold / Setting | Description |
|---|---|---|---|
| `rule_after_hours_download` | `rule` | `>= 50` confidential downloads, `22:00-06:00` | Detects bulk overnight confidential file downloads |
| `rule_external_confidential_email` | `rule` | Outbound attachment to non-company email after confidential access | Flags external exfiltration via email (higher score for personal email) |
| `rule_usb_confidential_copy` | `rule` | Unregistered USB, `> 200 MB` copied | Flags large copies to unapproved USB drives |
| `rule_after_hours_print` | `rule` | `>= 30` confidential pages, `19:00-06:00` | Flags bulk after-hours confidential printing |
| `rule_exfil_network` | `rule` | `> 500 MB` outbound to non-approved domain | Flags large network transfers outside approved domains |
| `rule_suspicious_login` | `rule` | `>= 3` failed logins + success from new IP/location | Flags credential-stuffing / anomalous access patterns |
| `ml_isolation_forest` | `isolation_forest` | Top `1.5%` anomaly score (`n_estimators=200`, `seed=42`) | Flags anomalous employee-days with top z-score feature explanations |
| `ml_autoencoder` | `autoencoder` | PyTorch CPU (`11-16-6-16-11`), top `1.5%` MSE (`seed=42`) | Trained on lowest 90% normal days; flags high reconstruction error |
| `email_shield` | `email_shield` | 9 transparent email rules (0.7) + TF-IDF Logistic Regression (0.3) | Scores every email in `mail_scores.json` and emits `phishing` / `impersonation` alerts |

## CP2 Email Signals (`mail_rules.py`, `mail_ml.py`, `mail_corpus.py`)

- `lookalike_domain`: detects edit distance 1 to 3, added suffixes/words, and homoglyphs against `dundermifflin.example` and trusted vendors.
- `display_name_mismatch`: detects employee display-name spoofing while allowing legitimate nicknames paired with the employee's real address.
- `reply_to_mismatch`, `link_mismatch`, `auth_fail` (SPF/DKIM), `urgency_language`, `first_time_sender`, `young_domain` (`<= 30` days), `sensitive_ask`, and `text_model` (synthetic TF-IDF word + char n-gram logistic classifier).
