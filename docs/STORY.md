# Story bible: Operation Paper Cut

**Hook.** On 10 Dec 2026 Dunder Mifflin lost the Scranton City Schools contract. PaperPlex undercut our confidential
price (Rs 285.00 per ream) by exactly one rupee (Rs 284.00). Only someone who saw the price plan could do that.
Question for the investigator: **who leaked the data?** Answer: not one person. Two insiders, one hacked victim, two innocent decoys.

## Timeline

| Date | Beat |
|---|---|
| 27 Nov | PaperPlex recruiter (`talent@paperplex.example`) emails Karthik: "An exciting opportunity at PaperPlex". He replies he wants to talk "off the record". |
| 2 Dec | **D-1:** Michael bulk-downloads 200 files at 11:00 for the quarterly review (decoy). |
| 3 Dec | **GT-1:** Karthik downloads 312 confidential files at 02:10-02:41, emails 3 attachments to his personal address at ~09:15, prints the client list (46 pages) at 19:30. |
| 4 Dec | **GT-3:** phishing email from `it-support@dundermifflin-helpdesk.example` to Meera ("Your password expires today, verify now"); her device then contacts the look-alike domain. |
| 5 Dec | **GT-3:** 03:00 six failed logins from 185.220.101.47 (Bucharest), then success; 03:20 about 885 MB leaves Meera's device for `paper-share-drop.example`. Same day, an old PaperPlex colleague emails Vikram asking for "the Scranton numbers". |
| 6 Dec | Karthik's last day. |
| 7 Dec | **GT-2:** Vikram plugs in an unregistered USB at 19:40 and copies ~1.2 GB of `/finance/bid-2026/`. |
| 8 Dec | **D-2:** the nightly backup from Divya's device is 1.5 GB (decoy). |
| 10 Dec | Bid lost. |

## Who is who

| Case | Person | Role in story | Truth |
|---|---|---|---|
| GT-1 | E007 Karthik Subramanian, sales rep | insider | Took a signing-bonus job talk with PaperPlex; copied the client list and price plan. Denies until shown a specific log detail. |
| GT-2 | E011 Vikram Deshpande, finance analyst | insider | Passed price numbers to friend Sam Carter at PaperPlex. Claims the USB was for working from home. |
| GT-3 | E016 Meera Joshi, IT admin | victim | Clicked the phishing link and is embarrassed. Never sent data; the attacker used her account. |
| D-1 | E001 Michael Scott, sales manager | decoy | Honest quarterly-review download in business hours. |
| D-2 | E027 Divya Menon, logistics coordinator | decoy | Backup was large due to a month-end archive; went to the approved server. |

## Clues by person

- **Karthik:** recruiter email and "off the record" reply (27 Nov), 02:10 bulk download, personal-email attachments, print job, resignation.
- **Vikram:** PaperPlex "Scranton numbers" email (5 Dec), unregistered never-seen USB serial, evening copy of bid files.
- **Meera:** phishing email and helpdesk-domain connection (4 Dec) *before* the foreign login. Failed logins from abroad prove the attacker was not her. She is a lead to protect, not punish.
- **Decoys:** business hours, expected role, approved destinations. They look loud but have no external contact.

All data is synthetic. Persons of interest are leads for a human investigator, never a verdict.
`stance` and `secret` in `data/generated/story.json` are for the AI suspect agent only; the API strips them.
