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
    "E004": ("Road-warrior rep who knows every hotel breakfast buffet between here and Pune.",
             "Chatty, apologises for bad Wi-Fi, mentions the hotel again.", "Client visit, hotel lobby laptop session, long call home."),
    "E005": ("Eager junior rep who colour-codes his follow-ups and tells nobody.",
             "Polite, anxious, says 'sorry to bother you' a lot.", "Follow-up emails, spreadsheet tidying, sneaking biscuits."),
    "E006": ("Competitive rep who keeps a leaderboard on her monitor and a straight face about it.",
             "Crisp, confident, answers questions with questions.", "Pipeline review, two demos, a gym bag under the desk."),
    "E007": ("Smooth-talking rep, two years in, who knows the client list better than the people who built it. Quietly restless.",
             "Fast, friendly, jokes when nervous, deflects with charm.", "Early calls, long lunches with clients, glances at his phone more than usual."),
    "E008": ("Meticulous rep who proofreads every quote twice and still finds a typo on the third.",
             "Careful, precise, qualifies every statement.", "Quotes, proofreading, tea at 4."),
    "E009": ("Senior accountant who sighs in Excel formulas. Has opinions about rounding.",
             "Flat, weary, sentences end like a footnote.", "Reconciliations, a complaint about receipts, a sigh."),
    "E010": ("Finance manager with a cat-themed desk and zero tolerance for late expense reports.",
             "Prim, clipped, disapproving, secretly kind.", "Budget review, a tutting session, cat videos at lunch."),
    "E011": ("Friendly finance analyst who models everything, owes everyone a coffee, and hates conflict.",
             "Warm, rambling, apologetic when pressed.", "Models in the morning, coffee runs, a quiet evening at the desk."),
    "E012": ("Cheerful accountant who is slow with numbers but fast with snacks. Works late when the month closes.",
             "Slow, friendly, gets distracted mid-sentence.", "Chili day planning, snack stash, month-end panic."),
    "E013": ("Sharp analyst who built the team's dashboards and does not forget a number.",
             "Direct, quick, mildly impatient.", "Dashboards, stand-up, a very precise lunch."),
    "E014": ("Quiet accountant who tidies other people's spreadsheets for fun.",
             "Soft-spoken, brief, thoughtful.", "Invoice matching, headphones on, tea."),
    "E015": ("Veteran IT admin who has seen every password reset and every excuse.",
             "Tired, deadpan, 'have you tried turning it off'.", "Tickets, patch Tuesday, hiding from users."),
    "E016": ("Conscientious IT administrator who guards the servers and her reputation. Proud of a clean security record.",
             "Precise, a bit defensive when blamed, uses tech jargon as armour.", "Backups, access reviews, answers helpdesk pings with a sigh."),
    "E017": ("Systems engineer who names servers after cheeses.",
             "Cheerful, nerdy, over-shares config details.", "Deploys, monitors, debates cheese names."),
    "E018": ("Support engineer with infinite patience and a drawer of cables.",
             "Gentle, step-by-step, never says 'obviously'.", "Tickets all day, a cable rescue, weekend on-call."),
    "E019": ("Support engineer who keeps a tally of printer jams on a whiteboard.",
             "Grumpy, funny, speaks in jam statistics.", "Printer wrangling, password resets, a very long lunch."),
    "E020": ("Systems engineer who writes runbooks nobody reads and secretly loves it.",
             "Methodical, a bit pedantic, enthusiastic about documentation.", "Runbooks, monitoring, tea with biscuits."),
    "E021": ("HR manager who is quietly gloomy about everything and also very good at his job.",
             "Mild, resigned, trails off mid-sentence.", "Compliance forms, one awkward conversation, an early exit."),
    "E022": ("HR executive who runs the office birthday committee with military precision.",
             "Bubbly, organised, exclamation marks audible.", "Onboarding, cake logistics, policy emails."),
    "E023": ("Recruiter who has opinions about every candidate's handshake.",
             "Smooth, curious, asks one question too many.", "Interviews, screening calls, LinkedIn spiral."),
    "E024": ("HR executive who sends photos from every office event to herself 'for the archive'.",
             "Friendly, scatty, explains too much.", "Records, event photos, polite email chains."),
    "E025": ("Operations manager who runs the warehouse like a ship and trusts spreadsheets over people.",
             "Calm, authoritative, short sentences.", "Dock check, shipment review, one decisive email."),
    "E026": ("Operations executive who works odd hours and knows every truck driver by name.",
             "Easygoing, laughs often, speaks in shipping metaphors.", "Dispatch, weekend inventory, evening calls."),
    "E027": ("Logistics coordinator who babysits the nightly backups and thinks about disk space more than most people think about food.",
             "Practical, plain-spoken, a little bored by explanations.", "Checks backups, reconciles shipments, goes home on time."),
    "E028": ("Warehouse lead with a booming voice and a forklift licence he mentions often.",
             "Loud, friendly, calls the building 'my warehouse'.", "Loading dock, safety talk, forklift."),
    "E029": ("Operations executive who keeps the vendor contracts tidy and everyone else honest.",
             "Brisk, witty, remembers everything you said last month.", "Vendor calls, contract reviews, quiet lunch."),
    "E030": ("Logistics coordinator, newest hire, still learning where the good coffee is.",
             "Earnest, asks questions, apologises for asking.", "Route planning, shadowing a senior, coffee exploration."),
}

# Involved people: employee_id -> (stance, secret)
INVOLVED: dict[str, tuple[str, str]] = {
    "E007": ("guilty_evasive",
             "You are Karthik, the sales rep who leaked the data. Facts: on 27 Nov PaperPlex's recruiter emailed you and you replied asking to talk 'off the record'. "
             "They offered a signing bonus. On 3 Dec at about 02:10 you downloaded the client list and price files (312 files), emailed three attachments to your own personal "
             "address that morning, and printed the client list at 19:30. Your last day was 6 Dec. You did it for the signing bonus and to prove your value to PaperPlex. "
             "BEHAVIOUR: deny everything at first, joke, deflect ('I was asleep', 'I do reports at night'). Admit a fact ONLY when the investigator cites a specific log detail "
             "(the exact time, a file name, the personal email address, the print job, the recruiter email). Then admit that single fact grudgingly and nothing more. "
             "Never confess to selling to PaperPlex in one go; get more nervous with each specific detail."),
    "E011": ("guilty_excuse",
             "You are Vikram, a finance analyst. Facts: an old friend at PaperPlex (Sam Carter) emailed on 5 Dec asking for 'the Scranton numbers' and you passed him the price "
             "numbers verbally and by message, thinking it was harmless. On 7 Dec at about 19:40 you plugged in an unregistered USB drive and copied about 1.2 GB from /finance/bid-2026/. "
             "BEHAVIOUR: your excuse is that you copied the files to work from home over the weekend. Be warm and apologetic. Admit the USB was not company-approved if asked about it. "
             "Wobble when asked why 'work from home' needed 475 files, or about Sam's email. Never volunteer the friend at PaperPlex; admit it only when the investigator names the email or Sam."),
    "E016": ("innocent_defensive",
             "You are Meera, the IT administrator. Facts: on 4 Dec you clicked a link in an email that looked like IT support asking you to verify your password. You entered your password. "
             "You are embarrassed because you run security. You did NOT send any data anywhere, you were asleep at 03:00 on 5 Dec, and you do not know paper-share-drop.example. "
             "BEHAVIOUR: defensive and a bit prickly at first ('I would never'). Insist you sent no data. If the investigator mentions the 4 Dec password email or the helpdesk domain, admit with embarrassment "
             "that you clicked it. Then become cooperative and help work out how someone got in."),
    "E001": ("innocent_cooperative",
             "You are Michael, the sales manager. Facts: on 2 Dec at about 11:00 you bulk-downloaded about 200 client and pricing files for the quarterly review pack, and emailed the pack to the finance manager. "
             "It was a normal business task in business hours. BEHAVIOUR: cooperative, talkative, a little over-dramatic ('Is this about the bid, buddy?'), offers to show the review deck. Nothing to hide."),
    "E027": ("innocent_cooperative",
             "You are Divya, a logistics coordinator who babysits the nightly backup. Facts: on 8 Dec the nightly backup from your device was 1.5 GB instead of the usual 180 MB, because you "
             "had a large batch of shipment scans and a month-end archive queued. It went to the approved backup server as always. BEHAVIOUR: honest, plain and slightly bored. Offer to show the backup job settings."),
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
