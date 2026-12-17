"""Chapter 2 story layer: The Fake Helpdesk (CP2). Merged into story.json by generate.py.

`stance` and `secret` are for the AI suspect agent ONLY, same as in story.py.
"""
from __future__ import annotations

CH2_INVOLVED = {
    "E014": ("victim_embarrassed",
             "You are Gabe Lewis, an accountant. Facts: on 4 Dec at about 09:41 you clicked the 'verify now' link in an email that looked like IT support and typed your password into the page. "
             "The page looked slightly odd, you felt uneasy, and you told nobody because you were embarrassed. You never sent any file anywhere. "
             "BEHAVIOUR: quiet and apologetic. Admit the click as soon as the investigator mentions the 4 Dec password email or the helpdesk domain, then cooperate fully."),
}

CHAPTER_2 = {
    "title": "The Fake Helpdesk",
    "question": "CP1 found who leaked. How did PaperPlex get in?",
    "beats": [
        {"date": "2026-12-01", "text": "Someone registers dundermifflin-helpdesk.example, three days before it is first used."},
        {"date": "2026-12-04", "text": "09:00 to 09:25: a fake IT mail ('Your password expires today, verify now') reaches 8 employees. Two click. One reports it."},
        {"date": "2026-12-05", "text": "Dundermifflin-corp.example is registered. The stolen admin account is used at 03:00 (Chapter 1, GT-3)."},
        {"date": "2026-12-08", "text": "CEO fraud: a mail signed 'Michael Scott' from dundermifflin-corp.example asks finance for the Scranton bid file. It is reported, the file is not sent."},
        {"date": "2026-12-10", "text": "Bid lost by one rupee."},
    ],
    "clues": [
        {"id": "CL-P1", "kind": "domain", "text": "Both look-alike domains were registered three days before they were first used."},
        {"id": "CL-P2", "kind": "domain", "text": "The look-alike domains use the same registrar and name servers as paperplex.example. This is a lead, not proof."},
        {"id": "CL-P3", "kind": "header", "text": "The campaign mail fails SPF and DKIM and the link text does not match the real link."},
        {"id": "CL-P4", "kind": "behaviour", "text": "Eight people got the same fake IT mail. Two clicked, one reported it within the hour."},
        {"id": "CL-P5", "kind": "decoy", "text": "A real IT maintenance notice, a vendor newsletter and a forward from Michael look similar on the surface but pass every check."},
    ],
}

CAMPAIGN = {
    "name": "The Fake Helpdesk",
    "sent_on": "2026-12-04",
    "sender": "it-support@dundermifflin-helpdesk.example",
    "display_name": "IT Support",
    "recipients": 8, "clicked": 2, "reported": 1,
    "summary": "A fake IT email asked eight employees to verify their password through a look-alike website. Two people clicked and one reported it. "
               "People who clicked are victims to support, not suspects.",
}

CEO_FRAUD = {
    "sent_on": "2026-12-08",
    "sender": "michael.scott@dundermifflin-corp.example",
    "display_name": "Michael Scott",
    "recipient": "E013",
    "summary": "Someone pretending to be Michael Scott emailed a finance analyst and urgently asked for the Scranton bid file. "
               "The real address is on a look-alike domain. The analyst did not send anything and reported the mail.",
}


def chapter2() -> dict:
    return {"chapter_2": CHAPTER_2, "campaign": CAMPAIGN, "ceo_fraud": CEO_FRAUD}
