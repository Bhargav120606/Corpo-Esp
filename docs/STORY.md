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

---

# Chapter 2: The Fake Helpdesk (CP2)

CP1 found who leaked. Chapter 2 asks **how PaperPlex got in**. The answer is a fake IT helpdesk, and a boss who was never really writing.

## Timeline

| Date | Beat |
|---|---|
| 1 Dec | `dundermifflin-helpdesk.example` is registered, 3 days before first use. |
| 4 Dec 09:00 to 09:25 | Fake IT mail "Your password expires today, verify now" goes to 8 employees. Display name "IT Support", SPF and DKIM fail. The link text says dundermifflin.example, the real link goes to the look-alike. E014 Aditya clicks at about 09:32. E018 Isha reports it. Meera (E016) receives her copy later and clicks at 15:14 (the CP1 mail, reused). |
| 5 Dec | `dundermifflin-corp.example` and `dundermifflin-ceo.example` are registered. Meera's account is used at 03:00 (Chapter 1, GT-3). |
| 8 Dec 10:20 | CEO fraud: "Michael Scott" at `michael.scott@dundermifflin-corp.example` urgently asks finance analyst E013 Sneha for the Scranton bid file. She does not send it and reports it. |
| 10 Dec | Bid lost by one rupee. |

## Who is who

| Id | Person | Role | Truth |
|---|---|---|---|
| P-1 | E016 Meera, E014 Aditya | clickers, victims | Entered passwords on the look-alike page. Support them, do not blame them. |
| P-1 | E018 Isha | reporter | Reported the mail. The reason the campaign was caught. |
| P-2 | E013 Sneha | CEO fraud target | Refused and reported. |
| P-D1 | E022 | decoy | Real internal maintenance notice with urgency words, SPF pass. |
| P-D2 | E025 | decoy | Real StaplerCo newsletter, "Limited time offer", SPF pass. |
| P-D3 | E010 | decoy | Real forward from Michael. Display name "Mike (Regional Manager)" differs, address is correct. |

## Clues (leads, not proof)

- The look-alike domains were registered 3 days before first use and share registrar and name servers with `paperplex.example`.
- SPF and DKIM fail, link text does not match the real link, display name does not match the sending domain.
- Eight people got the same mail: two clicked, one reported.
- Decoys use the same surface tricks (urgency, offers, nickname) but pass every check.

The system never says anyone is a spy or at fault. A person who clicked is a victim to support.

