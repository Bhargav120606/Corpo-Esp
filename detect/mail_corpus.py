"""Synthetic training corpus for email text classification.

Contains self-contained phishing, impersonation, and legitimate workplace email
templates so the ML text model never trains on project evaluation data.
"""

from __future__ import annotations

PHISHING_TEMPLATES: list[tuple[str, str]] = [
    ("Your password expires today, verify now", "IT Support notice: your corporate password expires today. Click here to verify now or lose mailbox access."),
    ("Action required: verify your account credentials", "Dear user, suspicious login detected. Verify your password immediately at the helpdesk portal."),
    ("Password reset required before 5 PM", "Security alert: confirm your login details now to avoid automatic account suspension."),
    ("Urgent: mailbox quota exceeded, verify login", "Your inbox is full. Sign in at the verification link immediately to keep receiving messages."),
    ("Mandatory SSO re-authentication", "Your single sign-on token has expired. Re-enter your username and password at the support link."),
    ("IT Helpdesk: verify your credentials now", "Routine check failed on your account. Visit our helpdesk page to confirm your password today."),
    ("Security notice: update expired password", "Passwords older than 30 days will be locked tonight. Click the link below to validate your login."),
    ("Urgent IT Alert: confirm identity", "Unusual sign-in from an unrecognized browser. Confirm your corporate password right away."),
    ("Account deactivation warning", "Your email account will be disabled in 2 hours unless you verify your account via the portal."),
    ("Final reminder: password expiration", "Last chance to retain mailbox access. Open the verification portal and submit your current password."),
    ("Action required: MFA token expired", "Multi-factor token sync failed. Re-verify your login credentials immediately using the link."),
    ("IT Service Desk: urgent verification", "Please review your pending security verification and enter your domain password before end of day."),
    ("Confirm your remote VPN credentials", "VPN gateway upgrade requires every staff member to re-enter their password on the portal."),
    ("Urgent: shared drive access revoked", "Your document access has been paused. Sign in on the external check page to restore permissions."),
    ("Helpdesk ticket #4401: verify user", "An open ticket requires password confirmation. Complete the form immediately to prevent lockout."),
    ("Notice: email certificate expired", "Click to renew your employee certificate by entering your current account credentials."),
]

IMPERSONATION_TEMPLATES: list[tuple[str, str]] = [
    ("Urgent request: confidential bid file", "Hi, I am stepping into a meeting. Send me the confidential bid file and pricing sheet right now."),
    ("Need Scranton bid numbers immediately", "Are you at your desk? Please send the latest Scranton bid pricing PDF urgently before noon."),
    ("Quick favor, confidential price plan", "I need you to email me the client price plan immediately. Keep this between us for now."),
    ("Urgent wire transfer approval needed", "In a board call, cannot talk. Process the vendor wire transfer immediately and confirm."),
    ("Send client list and pricing", "Please attach the updated client list and price per ream breakdown right away. Urgent."),
    ("Need gift cards for client appreciation", "Can you purchase five gift cards right now and email me the codes? In a client meeting."),
    ("Confidential: send Q4 bid spreadsheet", "Forward the Q4 bid spreadsheet to this address immediately. Do not loop in the wider team."),
    ("Urgent executive request", "Please share the confidential customer quote document right now so I can review before the pitch."),
    ("Need updated payroll export today", "Send the employee compensation sheet to me immediately for an emergency audit."),
    ("Immediate action: vendor invoice wire", "Please rush payment on the attached invoice via wire transfer before the bank cutoff."),
    ("Confidential bid review", "Send over our confidential price per ream file right now, I am on mobile and cannot reach the drive."),
    ("Urgent: forward signed contract", "Please email the confidential contract PDF immediately; I need it for a call in five minutes."),
]

LEGITIMATE_TEMPLATES: list[tuple[str, str]] = [
    ("Planned IT maintenance notice tonight", "Scheduled server patching runs tonight at 22:00. Save your work before logging out. No action required."),
    ("Urgent: server maintenance window tonight", "IT maintenance starts at 23:00 tonight. Services may pause briefly for 10 minutes. Contact internal helpdesk if needed."),
    ("Limited time offer on office supplies", "StaplerCo seasonal catalog is out! Limited time offer on bulk copy paper and binders through Friday."),
    ("Weekly supply newsletter", "Spring discounts on stationery, folders, and toner cartridges for registered corporate accounts."),
    ("Re: Weekly sync", "Thanks, please see the notes from our Tuesday standup below. Let me know if anything is missing."),
    ("Action items from sales review", "Sharing the update as discussed in this morning's call. Happy to walk through the slides tomorrow."),
    ("Lunch on Friday?", "Hey team, anyone up for lunch at the corner cafe at 12:30 this Friday?"),
    ("FYI: schedule update", "Moving our Thursday logistics check-in to 15:00 so operations can join after the shipment arrives."),
    ("Re: Order #4997", "Order #4997 has shipped and tracking details are attached for your records."),
    ("Meeting notes and follow up", "Attached the meeting minutes from yesterday. No urgent changes needed before next Monday."),
    ("Quarterly town hall reminder", "Join the regional all-hands in Conference Room B at 16:00. Coffee and snacks provided."),
    ("Printer maintenance complete", "Facilities replaced the toner on Floor 2. Printing is back to normal."),
    ("Updated onboarding checklist", "HR updated the new-hire checklist for December starters. Let us know if you have questions."),
    ("Re: Vendor follow-up", "Thanks for sending the delivery receipt. Finance has logged it for month-end reconciliation."),
    ("Holiday office hours", "Please note the Scranton warehouse closes at 17:00 on Friday for inventory count."),
    ("Q4 budget review deck", "Hi team, attached is the draft Q4 budget deck ahead of Friday's finance review."),
    ("Forwarded: client meeting notes", "Forwarding Mike's notes from the school district call. Everything looks on track for next week."),
    ("Newsletter: paper stock availability", "Recycled letter-size stock is back in warehouse inventory. Place normal orders via the portal."),
    ("IT security tip of the month", "Reminder: never share your password. Internal IT never asks for passwords over email links."),
    ("Delivery schedule confirmation", "Confirming Tuesday morning pallet arrival at Loading Dock 2. Call dispatch if delayed."),
]


def build_synthetic_corpus() -> tuple[list[str], list[int]]:
    """Return expanded synthetic ``(texts, labels)`` where 1=malicious, 0=benign."""
    texts: list[str] = []
    labels: list[int] = []

    prefixes = ["", "RE: ", "FWD: ", "[Internal] "]
    suffixes = ["", " Thank you.", " Please confirm receipt."]

    for idx, (subj, body) in enumerate(PHISHING_TEMPLATES):
        pref = prefixes[idx % 2]
        suf = suffixes[idx % len(suffixes)]
        texts.append(f"{pref}{subj} {body}{suf}".strip())
        labels.append(1)

    for idx, (subj, body) in enumerate(IMPERSONATION_TEMPLATES):
        pref = prefixes[idx % 2]
        suf = suffixes[(idx + 1) % len(suffixes)]
        texts.append(f"{pref}{subj} {body}{suf}".strip())
        labels.append(1)

    for idx, (subj, body) in enumerate(LEGITIMATE_TEMPLATES):
        pref = prefixes[idx % len(prefixes)]
        suf = suffixes[idx % len(suffixes)]
        texts.append(f"{pref}{subj} {body}{suf}".strip())
        labels.append(0)

    # Extra paired contrast variations so urgency words in IT/vendor mail do not trigger high scores alone.
    contrast_pairs = [
        ("System upgrade urgent notice: read only", "Internal IT maintenance window starts Saturday at 02:00. No password or login required.", 0),
        ("Limited time offer: copier lease renewal", "Your authorized office vendor offers discounted toner packages this month.", 0),
        ("Verify now: urgent password reset required", "Your domain password expires today. Click the verification link to enter your credentials.", 1),
        ("Urgent confidential bid file needed now", "Send the Scranton bid pricing spreadsheet to this external address immediately.", 1),
    ]
    for subj, body, label in contrast_pairs:
        texts.append(f"{subj} {body}")
        labels.append(label)

    return texts, labels
