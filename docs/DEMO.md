# 3-minute demo script

**0:00 The hook (20s).** "On 10 December we lost the Scranton schools bid. PaperPlex beat our confidential price by exactly one rupee. Somebody leaked it. We built Branch Shield Forensics to find out who, and to prove it."

**0:20 Identify (30s).** Open the dashboard. Point at the eval panel: 3 of 3 planted leaks detected, 0 of 2 decoys flagged. Mention three detector families (rules, isolation forest, autoencoder) and that every alert carries a plain-language explanation.

**0:50 The three cases (50s).**
1. *The 2 AM download* (E007 Karthik): 312 confidential files at 02:10, three attachments to his own address, a 46-page print, resignation. Open the timeline; show the 27 Nov PaperPlex recruiter email as the motive.
2. *The stolen account* (E016 Meera): phishing email on 4 Dec, six failed logins from Bucharest, then 885 MB to `paper-share-drop.example`. Stress: she is the **victim**, not the leaker.
3. *The USB copy* (E011 Vikram): unregistered USB at 19:40, 1.2 GB of bid files, after a friendly "Scranton numbers" email from PaperPlex.

**1:40 Decoys (15s).** Michael's 200-file download (business hours, expected role) and Divya's 1.5 GB backup (approved server). The system ranks them low: fewer false accusations.

**1:55 Replay and interrogation (35s).** Play the pixel replay of case 1. Then question Karthik: ask "Where were you at 2 AM?" and he deflects; ask about the personal-email attachment `client_list_master.xlsx` and he cracks. (Scripted fallback works without an API key.)

**2:30 Evidence chain (20s).** Press Verify: SHA-256 chain recomputed from the raw logs, `chain_valid: true`. Mention that editing one log row breaks every later hash (SDG 16: accountable institutions).

**2:50 Verdict and report (10s).** Accuse Karthik and Vikram, clear Meera, ask for more evidence on nobody. Show the score and export the Markdown report. "Leads for a human, never a verdict. SDG 16 and SDG 9."
