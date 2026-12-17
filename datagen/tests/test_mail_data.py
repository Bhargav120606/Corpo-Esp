"""CP2 mail data tests: determinism, old rows unchanged, join keys, campaign counts, decoys."""
import csv
import filecmp
import json
import subprocess
import sys
from pathlib import Path

import pytest

from datagen.generate import generate

ROOT = Path(__file__).resolve().parents[2]
OLD_FILES = ["employees.csv", "file_access.csv", "emails.csv", "usb_events.csv", "print_logs.csv", "logins.csv", "network_logs.csv"]


def rows(path):
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


@pytest.fixture(scope="module")
def gen(tmp_path_factory):
    a, b = tmp_path_factory.mktemp("a"), tmp_path_factory.mktemp("b")
    generate(a, 42)
    generate(b, 42)
    return a, b


def test_deterministic(gen):
    a, b = gen
    names = sorted(p.name for p in a.iterdir())
    assert "email_meta.csv" in names and "domains.csv" in names
    for n in names:
        assert filecmp.cmp(a / n, b / n, shallow=False), n


def test_old_rows_unchanged():
    """Rows committed before CP2 (git history at the merge base) must be a strict prefix of the new CSV."""
    try:
        base = subprocess.check_output(["git", "rev-parse", "0696ca4"], cwd=ROOT, stderr=subprocess.DEVNULL).decode().strip()
    except Exception:
        pytest.skip("CP1 base commit not available")
    for name in OLD_FILES:
        old = subprocess.check_output(["git", "show", f"{base}:data/generated/{name}"], cwd=ROOT).decode().replace("\r\n", "\n")
        new = (ROOT / "data/generated" / name).read_text(encoding="utf-8").replace("\r\n", "\n")
        assert new.startswith(old), name


def test_meta_one_row_per_email_and_join_keys(gen):
    a, _ = gen
    emails, meta = rows(a / "emails.csv"), rows(a / "email_meta.csv")
    assert [r["event_id"] for r in emails] == [r["event_id"] for r in meta]
    ids = [r["event_id"] for r in emails]
    assert len(ids) == len(set(ids))
    assert list(meta[0]) == ["event_id", "from_address", "display_name", "reply_to", "link_text", "link_url",
                             "spf", "dkim", "clicked", "clicked_at", "reported"]
    all_ids = set()
    for f in ["file_access", "emails", "usb_events", "print_logs", "logins", "network_logs"]:
        all_ids |= {r["event_id"] for r in rows(a / f"{f}.csv")}
    n_all = sum(len(rows(a / f"{f}.csv")) for f in ["file_access", "emails", "usb_events", "print_logs", "logins", "network_logs"])
    assert len(all_ids) == n_all, "event ids must be globally unique"
    for r in meta:
        assert r["spf"] in {"pass", "fail", "none"} and r["dkim"] in {"pass", "fail", "none"}
        assert r["clicked"] in {"0", "1"} and r["reported"] in {"0", "1"}
        assert (r["clicked"] == "1") == bool(r["clicked_at"])
        assert r["from_address"]


def test_campaign_counts(gen):
    a, _ = gen
    meta = rows(a / "email_meta.csv")
    camp = [r for r in meta if r["from_address"] == "it-support@dundermifflin-helpdesk.example"]
    assert len(camp) == 8
    assert sum(int(r["clicked"]) for r in camp) == 2
    assert sum(int(r["reported"]) for r in camp) == 1
    assert all(r["display_name"] == "IT Support" and r["spf"] == "fail" and r["dkim"] == "fail" for r in camp)
    emails = {r["event_id"]: r for r in rows(a / "emails.csv")}
    assert len({emails[r["event_id"]]["employee_id"] for r in camp}) == 8
    phish_to_meera = [r for r in emails.values() if r["employee_id"] == "E016" and r["subject"] == "Your password expires today, verify now"]
    assert len(phish_to_meera) == 1, "the CP1 phishing mail is reused, not duplicated"
    assert phish_to_meera[0]["event_id"] == "e-15523"
    clicked = {emails[r["event_id"]]["employee_id"] for r in camp if r["clicked"] == "1"}
    assert clicked == {"E016", "E014"}


def test_ceo_fraud_and_decoys(gen):
    a, _ = gen
    meta = {r["event_id"]: r for r in rows(a / "email_meta.csv")}
    emails = {r["event_id"]: r for r in rows(a / "emails.csv")}
    ceo = [r for r in meta.values() if r["from_address"] == "michael.scott@dundermifflin-corp.example"]
    assert len(ceo) == 1 and ceo[0]["display_name"] == "Michael Scott" and ceo[0]["spf"] == "fail" and ceo[0]["reported"] == "1"
    assert ceo[0]["reply_to"] and ceo[0]["reply_to"] != ceo[0]["from_address"]
    assert emails[ceo[0]["event_id"]]["employee_id"] == "E013"
    truth = json.loads((a / "ground_truth.json").read_text(encoding="utf-8"))
    by = {t["case_id"]: t for t in truth}
    assert {"GT-1", "GT-2", "GT-3", "D-1", "D-2", "P-1", "P-2", "P-D1", "P-D2", "P-D3"} <= set(by)
    assert len(by["P-1"]["email_event_ids"]) == 8 and set(by["P-1"]["clicked_employee_ids"]) == {"E016", "E014"}
    for d in ("P-D1", "P-D2", "P-D3"):
        assert by[d]["is_decoy"]
        m = meta[by[d]["event_ids"][0]]
        assert m["spf"] == "pass" and m["dkim"] == "pass"


def test_domains_and_story(gen):
    a, _ = gen
    dom = {r["domain"]: r for r in rows(a / "domains.csv")}
    for d in ["dundermifflin.example", "dundermifflin-helpdesk.example", "dundermifflin-corp.example", "staplerco.example", "paperplex.example"]:
        assert d in dom
    blob = json.dumps(list(dom.values())).lower()
    assert "malicious" not in blob and "ground truth" not in blob
    story = json.loads((a / "story.json").read_text(encoding="utf-8"))
    assert {"chapter_2", "campaign", "ceo_fraud"} <= set(story)
    assert story["campaign"]["recipients"] == 8


def test_no_dashes_in_new_text(gen):
    a, _ = gen
    for n in ["story.json", "domains.csv"]:
        text = (a / n).read_text(encoding="utf-8")
        assert "—" not in text and "–" not in text, n
