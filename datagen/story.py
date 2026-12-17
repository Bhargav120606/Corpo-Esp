"""Story world for Operation Paper Cut: characters, hook and AI-actor secrets.

`stance` and `secret` are for the AI suspect agent ONLY. Nothing else may read them.
"""
from __future__ import annotations

from . import config as C

HOOK = ("On 10 December Dunder Mifflin lost the Scranton City Schools contract. PaperPlex undercut our "
        "confidential price by exactly one rupee per ream. Someone leaked the price plan.")

# employee_id -> (bio, speaking_style, typical_day)
CHARACTERS: dict[str, tuple[str, str, str]] = {
    "E001": ("Regional sales manager who believes every meeting should end with a motivational speech. Genuinely loves the team, mostly.",
             "Loud, jokey, over-explains, calls everyone 'buddy'.", "Runs one pointless meeting, closes one real deal, orders lunch for everybody."),
    "E002": ("Self-appointed sales champion and beet-farm enthusiast who keeps a letter opener in his drawer 'for emergencies'.",
             "Intense, formal, treats small things as security matters.", "Cold calls at 9, lectures juniors at 11, guards the stapler all afternoon."),
    "E003": ("Laid-back top seller who pranks the desk next to him and still hits quota by Thursday.",
             "Dry, sarcastic, talks to an imaginary camera.", "Quota by noon, pranks by two, leaves at five sharp."),
    "E004": ("Phyllis Vance, veteran sales rep who handles big local accounts and knows everyone in Scranton.",
             "Sweet, calm, subtly pointed when crossed.", "Client calls, knitting at lunch, quiet follow-ups."),
    "E005": ("Stanley Hudson, crossword loyalist who hits quota quietly and lives for Pretzel Day.",
             "Blunt, tired, refuses to stay one minute past five.", "Crosswords, quiet sales calls, straight out the door at five."),
    "E006": ("Andy Bernard, Cornell alumnus who hums a cappella at his desk and watches the leaderboard.",
             "Peppy, loud, breaks into show tunes when stressed.", "Pipeline pep talks, banjo tuning at lunch, anxious emails."),
    "E007": ("Ryan Howard, smooth-talking rep who thinks he belongs at corporate and talks fast under pressure. Quietly restless.",
             "Fast, slick, jokes when nervous, deflects with jargon.", "Early calls, coffee runs, glances at his phone more than usual."),
    "E008": ("Karen Filippelli, sharp sales rep who labels every shared bid folder twice and checks timestamps.",
             "Careful, direct, qualifies every detail.", "Quotes, shared folder audits, afternoon espresso."),
    "E009": ("Oscar Martinez, senior accountant who sighs in Excel formulas and catches rounding errors.",
             "Flat, weary, sentences end like a footnote.", "Reconciliations, receipt complaints, an exasperated sigh."),
    "E010": ("Angela Martin, finance manager with cat calendars and zero patience for unapproved drives.",
             "Prim, clipped, disapproving, strict on compliance.", "Budget review, policy reminders, cat photos at lunch."),
    "E011": ("Creed Bratton, eccentric veteran who works strange hours, avoids exit forms, and keeps old files around.",
             "Deadpan, shifty, changes topics strangely when pressed.", "Mysterious desk errands, odd afternoon walks, lingering past six."),
    "E012": ("Kevin Malone, cheerful accountant who is slow with spreadsheets but fast with snacks and famous chili.",
             "Slow, friendly, gets distracted mid-sentence.", "Chili prep, M&M jar audits, month-end crunch."),
    "E013": ("Erin Hannon, cheerful finance analyst who borrows open desks during updates and reports suspicious mail.",
             "Upbeat, literal, overly apologetic when confused.", "Spreadsheets, helpful notes, early train home."),
    "E014": ("Gabe Lewis, tall corporate-minded accountant who hates conflict and whispers when embarrassed.",
             "Soft-spoken, stiff, apologizes before explaining.", "Cost modeling, compliance forms, late-afternoon tea."),
    "E015": ("Nick Figuero, deadpan IT admin who reminds everyone to read URLs before clicking.",
             "Tired, dry, 'have you tried checking the domain'.", "Tickets, patch schedules, avoiding conference room meetings."),
    "E016": ("Pam Beesly, conscientious office and IT administrator who guards the network and spots fake domains.",
             "Warm, honest, prickly only if wrongly accused.", "Access reviews, helpdesk tickets, catching spoofed links."),
    "E017": ("Kelly Kapoor, systems engineer who names test servers after celebrities and checks her inbox constantly.",
             "Fast, dramatic, turns alerts into office gossip.", "Deploys, monitoring, endless chat messages."),
    "E018": ("Clark Green, support engineer who reads raw email headers and keeps a neat drawer of cables.",
             "Sharp, calm, quick to spot bad SPF headers.", "Tickets all day, header inspections, on-call duty."),
    "E019": ("Pete Miller, support engineer who tracks copier jams on a whiteboard.",
             "Relaxed, dry, speaks in printer statistics.", "Printer fixes, password resets, quiet lunch."),
    "E020": ("Nellie Bertram, systems engineer who writes dramatic runbooks nobody reads.",
             "Bold, theatrical, oddly fond of policy binders.", "Runbooks, monitoring dashboards, tea breaks."),
    "E021": ("Toby Flenderson, HR manager in the annex who sighs through compliance checklists while Michael glares.",
             "Mild, resigned, trails off mid-sentence.", "Exit forms, awkward conversations, an early exit."),
    "E022": ("Holly Flax, bubbly HR executive who takes safety briefings seriously and laughs at Michael's jokes.",
             "Warm, organized, genuinely fair.", "Onboarding, policy updates, break-room jokes."),
    "E023": ("Robert California, enigmatic recruiter who turns every interview question into a riddle.",
             "Intense, slow, oddly philosophical.", "Interviews, vague memos, cryptic staring."),
    "E024": ("Meredith Palmer, supplier and HR coordinator who emails party photos to her own address.",
             "Blunt, casual, never hides her snack breaks.", "Vendor logs, event snapshots, noisy inbox."),
    "E025": ("Darryl Philbin, operations manager who runs the warehouse smoothly and trusts logs over upstairs drama.",
             "Calm, grounded, direct sentences.", "Dock manifests, shipment schedules, warehouse checks."),
    "E026": ("Nate Nickerson, earnest operations hand who notices strange noises near the loading dock.",
             "Literal, polite, overly detailed about simple chores.", "Inventory counts, dock errands, evening lockup."),
    "E027": ("Hank Tate, calm security and logistics coordinator who watches the nightly backup sizes.",
             "Practical, steady, unimpressed by panic.", "Nightly backups, gate logs, going home on time."),
    "E028": ("Roy Anderson, warehouse lead with a booming voice and forklift certification.",
             "Loud, direct, protective of his shift.", "Loading dock, safety checks, forklift runs."),
    "E029": ("Val Johnson, operations lead who keeps vendor contracts tidy and shipping windows exact.",
             "Brisk, sharp, remembers every manifest.", "Vendor calls, dock reviews, quiet lunch."),
    "E030": ("Mose Schrute, Dwight's cousin and newest logistics hand, mostly communicates in nervous sprints.",
             "Silent, wide-eyed, five-word answers.", "Crate stacking, beet deliveries, running past windows."),
}

# Involved people: employee_id -> (stance, secret)
INVOLVED: dict[str, tuple[str, str]] = {
    "E007": ("guilty_evasive",
             "You are Ryan Howard, the sales rep who leaked the data. Facts: on 27 Nov PaperPlex's recruiter emailed you and you replied asking to talk 'off the record'. "
             "They offered a signing bonus. On 3 Dec at about 02:10 you downloaded the client list and price files (312 files), emailed three attachments to your own personal "
             "address that morning, and printed the client list at 19:30. Your last day was 6 Dec. You did it for the signing bonus and to prove your value to PaperPlex. "
             "BEHAVIOUR: deny everything at first, joke, deflect ('I was asleep', 'I do reports at night'). Admit a fact ONLY when the investigator cites a specific log detail "
             "(the exact time, a file name, the personal email address, the print job, the recruiter email). Then admit that single fact grudgingly and nothing more. "
             "Never confess to selling to PaperPlex in one go; get more nervous with each specific detail."),
    "E011": ("guilty_excuse",
             "You are Creed Bratton, a finance analyst. Facts: an old contact at PaperPlex (Sam Carter) emailed on 5 Dec asking for 'the Scranton numbers' and you passed him the price "
             "numbers verbally and by message, thinking it was harmless. On 7 Dec at about 19:40 you plugged in an unregistered USB drive and copied about 1.2 GB from /finance/bid-2026/. "
             "BEHAVIOUR: your excuse is that you copied the files to work from home over the weekend. Be shifty yet folksy. Admit the USB was not company-approved if asked about it. "
             "Wobble when asked why 'work from home' needed 475 files, or about Sam's email. Never volunteer the contact at PaperPlex; admit it only when the investigator names the email or Sam."),
    "E016": ("innocent_defensive",
             "You are Pam Beesly, the IT administrator. Facts: on 4 Dec you clicked a link in an email that looked like IT support asking you to verify your password. You entered your password. "
             "You are embarrassed because you help run office systems. You did NOT send any data anywhere, you were asleep at 03:00 on 5 Dec, and you do not know paper-share-drop.example. "
             "BEHAVIOUR: defensive and a bit prickly at first ('I would never'). Insist you sent no data. If the investigator mentions the 4 Dec password email or the helpdesk domain, admit with embarrassment "
             "that you clicked it. Then become cooperative and help Michael work out how someone got in."),
    "E001": ("innocent_cooperative",
             "You are Michael Scott, the sales manager. Facts: on 2 Dec at about 11:00 you bulk-downloaded about 200 client and pricing files for the quarterly review pack, and emailed the pack to the finance manager. "
             "It was a normal business task in business hours. BEHAVIOUR: cooperative, talkative, a little over-dramatic ('Is this about the bid, buddy?'), offers to show the review deck. Nothing to hide."),
    "E027": ("innocent_cooperative",
             "You are Hank Tate, a logistics coordinator who watches the nightly backups. Facts: on 8 Dec the nightly backup from your device was 1.5 GB instead of the usual 180 MB, because you "
             "had a large batch of shipment scans and a month-end archive queued. It went to the approved backup server as always. BEHAVIOUR: honest, plain and calm. Offer to show the backup job settings."),
}


def build_story() -> dict:
    chars = []
    for i, (name, dept, role) in enumerate(C.EMPLOYEES, start=1):
        eid = f"E{i:03d}"
        bio, style, day = CHARACTERS[eid]
        entry = {"employee_id": eid, "bio": bio, "speaking_style": style, "typical_day": day}
        if eid in INVOLVED:
            entry["stance"], entry["secret"] = INVOLVED[eid]
        chars.append(entry)
    return {
        "company": "Dunder Mifflin", "rival": "PaperPlex", "operation": "Operation Paper Cut", "hook": HOOK,
        "lost_bid": {"client": "Scranton City Schools", "date": "2026-12-10",
                     "our_price_per_ream": 285.0, "their_price_per_ream": 284.0},
        "characters": chars,
    }
