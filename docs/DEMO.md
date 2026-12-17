# 4 minute demo script: CP1 and CP2 together

Story: Operation Paper Cut. CP1 finds who leaked the price plan. CP2 finds how PaperPlex got in. Same system, one desktop.
Run first: `make all`, then `make api` and `make frontend` (ports 8000 and 5173).

**0:00 Hook (20s).** "On 10 December we lost the Scranton schools bid to PaperPlex by exactly one rupee. Somebody leaked our price. We built Branch Shield Forensics to find who leaked it, and how they got in."

**0:20 CP1 Identify (30s).** Open the dashboard. Eval panel: 3 of 3 planted leaks found, decoys not flagged. Every alert has a plain-language explanation. Three detector families: rules, isolation forest, autoencoder.

**0:50 CP1 Investigate (45s).**
1. *The 2 AM download* (E007 Karthik): 312 files at 02:10, three attachments to his own address, a 46-page print, resignation. Timeline shows the 27 Nov PaperPlex recruiter email.
2. *The USB copy* (E011 Vikram): unregistered USB at 19:40, 1.2 GB of bid files, after a friendly "Scranton numbers" email.
3. *The stolen account* (E016 Meera): six failed logins from Bucharest, then 885 MB to `paper-share-drop.example`. She is the **victim**. "But how did the attacker get her password?" This is the bridge to CP2.

**1:35 CP2 Mail app: inspect (45s).** Open the Mail app on the desktop. Filter to Meera: the 4 Dec mail "Your password expires today, verify now" is marked **phishing**. Press Inspect. Show: display name "IT Support" but sender `it-support@dundermifflin-helpdesk.example`; SPF fail, DKIM fail; link text says `portal.dundermifflin.example` but the real link goes to `portal.dundermifflin-helpdesk.example`. Each signal has a weight, so the score is explainable. Show the domain card: registered 1 Dec, same registrar and name servers as paperplex.example. "A lead, not proof."

**2:20 CP2 Decoys (20s).** Open the real IT maintenance notice (urgent words), the StaplerCo "Limited time offer" newsletter and Michael's forward with a nickname. All safe: they pass SPF and DKIM and the links match. "Precision matters: we do not cry wolf." Eval panel: phishing recall 1.0, decoys flagged 0 of 3.

**2:40 CP2 Campaign view (40s).** Open Campaigns. CAMP-001: 8 recipients, 2 clicked, 1 reported. Point at the clickers (Meera and Aditya): "victims to support, not suspects." Point at the reporter (Isha): "the reason we caught it." CAMP-002: the CEO fraud, "Michael Scott" from `dundermifflin-corp.example`, reply-to a second look-alike; finance reported it and sent nothing. Click the linked case: the Meera case now shows the campaign.

**3:20 CP2 Respond (25s).** Press **Quarantine** on CAMP-001 (idempotent, saved). Press **Warn** for the 8 recipients. The case now reads "contained".

**3:45 Verdict and close (15s).** Accuse: Karthik and Vikram as insiders, Meera cleared as a victim, PaperPlex's way in is the fake helpdesk. Score shows verdict, evidence, verified chain, interviews and containment. "Leads for a human, never a verdict. SDG 16 and SDG 9."

Fallbacks: if the AI interview has no API key it falls back to scripted answers. If the API is down, the frontend uses its mock data.
