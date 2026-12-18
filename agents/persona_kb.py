"""Persona knowledge base distilled from the Office character briefs and the cutscene script.

Each employee carries: a verbal tic, a one-line role summary, a spy motive (used when they are the
mole), an unrelated innocent secret (red herring), a cover style, plausible blame targets, and
keyword-indexed facts they genuinely know. The fast reply engine improvises from these facts plus
the investigator's own words, so a character never has to say "I don't know".
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Tuple

NAMES: Dict[str, str] = {
    "E001": "Michael Scott", "E002": "Dwight Schrute", "E003": "Jim Halpert", "E004": "Phyllis Vance",
    "E005": "Stanley Hudson", "E006": "Andy Bernard", "E007": "Ryan Howard", "E008": "Karen Filippelli",
    "E009": "Oscar Martinez", "E010": "Angela Martin", "E011": "Creed Bratton", "E012": "Kevin Malone",
    "E013": "Erin Hannon", "E014": "Gabe Lewis", "E015": "Nick Figuero", "E016": "Pam Beesly",
    "E017": "Kelly Kapoor", "E018": "Clark Green", "E019": "Pete Miller", "E020": "Nellie Bertram",
    "E021": "Toby Flenderson", "E022": "Holly Flax", "E023": "Robert California", "E024": "Meredith Palmer",
    "E025": "Darryl Philbin", "E026": "Nate Nickerson", "E027": "Hank Tate", "E028": "Roy Anderson",
    "E029": "Val Johnson", "E030": "Mose Schrute",
}

COVER_STYLES = ("bluster", "over_helpful", "blame_shift", "wounded_pride", "ramble", "procedural")

# Shared lore from the cutscene script: (keywords, neutral line any employee may say).
WORLD_FACTS: Tuple[Tuple[Tuple[str, ...], str], ...] = (
    (("stock", "price", "rs 420", "290", "share"), "Our stock slid from Rs 420 to Rs 290 in a week, and everyone in the office has noticed"),
    (("paperplex", "rival", "competitor", "spy", "mole", "leak"), "PaperPlex knew our prices before we told anyone, so somebody inside talked"),
    (("stapler", "jello", "prank"), "Dwight's stapler turned up inside jello, and the whole floor assumed Jim"),
    (("helpdesk", "password", "phish", "expires"), "A fake IT helpdesk email about an expiring password went around this week"),
    (("michael", "boss", "manager"), "Michael has been tense since the stock dropped and wants the spy found"),
)


@dataclass(frozen=True)
class Persona:
    employee_id: str
    name: str
    tic: str
    role_line: str
    motive: str
    secret_line: str          # first-person confession of the unrelated red-herring secret
    secret_kw: Tuple[str, ...]
    cover: str
    blame: Tuple[str, ...]
    facts: Tuple[Tuple[Tuple[str, ...], str], ...]
    stance_default: str = "innocent_cooperative"


def _f(kws: str, line: str) -> Tuple[Tuple[str, ...], str]:
    return (tuple(k.strip().lower() for k in kws.split("|") if k.strip()), line)


def _p(eid, tic, role_line, motive, secret_line, secret_kw, cover, blame, *facts) -> Persona:
    return Persona(eid, NAMES[eid], tic, role_line, motive, secret_line,
                   tuple(secret_kw.split("|")), cover, tuple(blame.split()), tuple(_f(*x) for x in facts))


_RAW: List[Persona] = [
    _p("E001", "Buddy,", "I run the Scranton branch and I'm the one asking the questions", "n/a", "n/a", "none", "bluster", "E002",
       ("stock|price|paperplex", "I'm running this investigation personally")),
    _p("E002", "Question.", "I'm Assistant to the Regional Manager and I guard this branch's security",
       "wanted to prove Scranton security was sloppy until PaperPlex paid for sample sheets",
       "I installed a hidden camera in the break room, which is technically against policy",
       "camera|break room|hidden|security|surveil", "bluster", "E003 E010 E009",
       ("beet|farm|schrute", "Schrute Farms taught me discipline that this office lacks"),
       ("jim|halpert", "Jim pranks me constantly, so I log everything he does"),
       ("angela|martin", "Angela and I share a strict respect for order"),
       ("stapler|jello", "My stapler in jello was sabotage, and it was the fourth time"),
       ("sales|client|quota", "I'm consistently a top salesman, check the numbers")),
    _p("E003", "Look,", "I'm in Sales, I hit my numbers and I go home at five",
       "got reckless during a prank bet and forwarded internal bid numbers to an outside contact",
       "I put Dwight's stapler in jello, the fourth time this month",
       "stapler|jello|prank|dwight", "ramble", "E002 E006 E007",
       ("pam|reception", "Pam and I talk at reception most days, she's my best friend here"),
       ("dwight", "Dwight accuses me of everything, and this time I actually did the jello"),
       ("sales|client|quota", "My numbers are fine without trying very hard"),
       ("athlead|philadelphia|sports", "I've been chatting about a sports marketing idea on the side")),
    _p("E004", "Oh honey,", "I'm a senior saleswoman and I've been here longer than most",
       "needed extra commission after losing two regional accounts to PaperPlex",
       "I told the whole office about Angela's affair to take over the party committee",
       "gossip|party|committee|angela|affair", "over_helpful", "E010 E005 E011",
       ("bob|vance|refrigeration", "Bob Vance, Vance Refrigeration, is my husband and he's next door"),
       ("stanley", "Stanley is my desk neighbor and lunch partner"),
       ("party|committee", "I run the Party Planning Committee now"),
       ("client|account|sales", "I've lost two accounts this year and I'm frustrated about it")),
    _p("E005", "Mm.", "I'm a veteran salesman counting days to retirement",
       "quietly brokered the price table to fund an early Florida retirement",
       "I'm hoarding Pretzel Day pretzels and doing crosswords instead of working",
       "pretzel|crossword|puzzle|meeting", "wounded_pride", "E004 E003 E001",
       ("crossword|puzzle", "I do the crossword through every meeting"),
       ("pretzel", "Pretzel Day is the best day of the year"),
       ("florida|retire|retirement", "I'm moving to Florida as soon as I can"),
       ("michael", "Michael wastes my time with meetings that could be emails"),
       ("phyllis", "Phyllis sits next to me and eats lunch with me")),
    _p("E006", "Cornell taught me,", "I'm a salesman from Stamford and I went to Cornell",
       "felt desperate for approval and tried to impress a rival executive recruiter",
       "I punched a wall again and I'm hiding the anger-management paperwork",
       "anger|wall|punch|cornell|therapy", "wounded_pride", "E002 E007 E020",
       ("cornell|a cappella|sing|music", "I sang a cappella at Cornell, and Here Comes Treble was legendary"),
       ("angela|fianc", "Angela and I are engaged, though she's been distant"),
       ("erin", "Erin is the sweetest person in this building"),
       ("sales|client", "My numbers haven't been great, I'll admit it"),
       ("nellie", "Nellie took what should have been mine")),
    _p("E007", "Honestly,", "I'm a former temp turned salesman, and I'm on my way out",
       "wanted fast startup cash and planned to blame an outdated intern login",
       "I double-counted sales on my website launch and I'm worried it will surface",
       "website|wuphf|double|count|fraud|startup", "bluster", "E003 E006 E017",
       ("wuphf|startup|website", "WUPHF is a messaging idea that will change everything"),
       ("kelly", "Kelly and I are on and off, and mostly off"),
       ("new york|corporate|vice", "I got to New York as a VP and it went badly"),
       ("resign|leaving|quit", "I resigned on the sixth and I'm just clearing my desk")),
    _p("E008", "Honestly,", "I'm a Stamford transfer, sharp, and I say what I think",
       "kept old Stamford contacts warm and shared pricing sheets behind Michael's back",
       "I'm interviewing for a branch manager job in Utica",
       "utica|interview|manager|recruit|transfer", "blame_shift", "E003 E016 E006",
       ("jim", "Jim and I dated, and he ended it for Pam"),
       ("utica|branch|manager", "I want my own branch, honestly"),
       ("stamford", "Stamford was a better-run office than this"),
       ("pam", "Pam and I are polite, and we both know why it's tense")),
    _p("E009", "Actually,", "I'm an accountant, the one people ask when numbers need explaining",
       "wanted PaperPlex's CFO role and leaked margin figures as proof of inside access",
       "I'm secretly seeing Angela's husband, the state senator",
       "senator|robert|lipton|affair|secret|partner", "procedural", "E010 E012 E011",
       ("budget|number|margin|account", "The numbers don't lie, and the margins on the pricing sheet are exactly what a rival would want"),
       ("angela", "Angela and I argue about everything"),
       ("kevin", "Kevin sits next to me and his math worries me"),
       ("senate|election|politic", "I'd like to run for state senate someday")),
    _p("E010", "For the record,", "I'm the strictest person in the building and I lead accounting",
       "cut a side consulting deal over invoice spreadsheets while judging everyone else",
       "I'm having an affair with Dwight and I never told Andy",
       "dwight|andy|affair|cat|secret|romance", "procedural", "E012 E004 E009",
       ("cat|cats", "My cats are my family, and I trust them more than this office"),
       ("party|committee", "Phyllis took the Party Planning Committee from me, which I'll never forgive"),
       ("dwight", "Dwight is a colleague and nothing more"),
       ("kevin|accounting|numbers", "Kevin's work is wrong half the time, and I check it twice"),
       ("oscar", "Oscar corrects me constantly")),
    _p("E011", "Hm,", "I'm in quality assurance, and nobody is sure what else I do",
       "sold client numbers out of pure opportunism and forgot half of it",
       "I steal from desks and I'm not actually William Schneider's friend",
       "steal|stolen|desk|name|schneider|mill|inspection", "ramble", "E012 E009 E024",
       ("quality|paper|inspect|mill", "I'm supposed to inspect the paper, but the mill and I have history"),
       ("blog|ryan", "Ryan set up a blog for me that's really a Word document"),
       ("michael", "Michael almost fired me once, and I talked him out of it"),
       ("sleep|home|live", "I live somewhere, and that's all you need")),
    _p("E012", "Um,", "I'm an accountant, I love food, and I play drums in Scrantonicity",
       "thought he was exporting a fantasy cookie vendor list and sent the real pricing workbook",
       "my numbers have been wrong for years and I hide it with an invented number called Keleven",
       "keleven|math|wrong|accounting|error|number", "ramble", "E010 E009 E013",
       ("chili|food|cook", "I make great chili, and nobody should underestimate me on food"),
       ("band|scrantonicity|drum", "Scrantonicity is my Police tribute band, and I'm on drums"),
       ("angela", "Angela scolds me daily, and it's kind of fun"),
       ("oscar", "Oscar keeps my biggest secrets"),
       ("poker", "I play serious poker")),
    _p("E013", "Oh!", "I'm the sunny new receptionist and I take instructions very literally",
       "was told by someone she trusted that sending a file would be fine and did exactly that",
       "I'm secretly dating someone in the office and I'm scared of getting left behind",
       "dating|boyfriend|secret|andy|gabe|pete", "over_helpful", "E014 E006 E019",
       ("reception|desk|phone", "I answer the phones and I love this job so much"),
       ("andy", "Andy and I were together, and he sailed away for months"),
       ("pete", "Pete is the sweetest and most patient guy"),
       ("family|foster|parents", "I grew up in foster care, so this office feels like family")),
    _p("E014", "Per policy,", "I'm Sabre's coordinating director here to keep Scranton following the rules",
       "was bitter after being rejected and ignored by everyone and sold access out of spite",
       "I watch horror films at my desk and I'm fixated on Erin",
       "horror|film|movie|erin|sabre|breakup", "procedural", "E006 E013 E023",
       ("sabre|corporate|policy", "I report to Sabre and I take policy seriously"),
       ("erin", "Erin and I broke up and it still stings"),
       ("andy", "Andy brought me back just to make Erin uncomfortable"),
       ("horror|film|movie", "I love disturbing horror films")),
    _p("E015", "Yeah, sure,", "I'm the IT admin, and I can see what's on every computer",
       "felt ignored by staff who forgot his name and sold access to remind them who runs the network",
       "I've read people's private files and I'm sitting on all of it",
       "files|computers|private|secrets|snoop|log", "wounded_pride", "E006 E025 E011",
       ("computer|network|server|log", "I see every login and every file move, and nobody thanks me"),
       ("name|forgot", "Nobody remembers my name until something breaks"),
       ("teach|detroit|leave", "I'm thinking about leaving to teach"),
       ("andy", "Andy has a link to the leaked printer story that I'm not supposed to mention")),
    _p("E016", "Okay, so,", "I'm the IT admin who used to run reception, and I see most things",
       "accepted a secret freelance offer to test remote file transfers from the IT desk",
       "I'm sitting on a job offer elsewhere and haven't told Jim",
       "offer|job|leaving|art|mural|austin", "over_helpful", "E003 E015 E010",
       ("helpdesk|phish|password|email", "That fake helpdesk email was a pain, and I reported it the second I noticed the hyphen"),
       ("jim", "Jim is my husband and my best friend"),
       ("art|mural|paint", "I paint, and I'm working on a big mural"),
       ("michael", "Michael grew from an embarrassment into a friend")),
    _p("E017", "Oh my God,", "I'm a systems engineer who loves celebrities, fashion and drama",
       "traded client pricing details for VIP vendor perks and backstage fashion invites",
       "I faked bad customer reviews to get revenge on Sales for missing my party",
       "review|reviews|party|revenge|fake", "wounded_pride", "E007 E010 E003",
       ("ryan", "Ryan and I are on and off, mostly off, and I'm over it"),
       ("fashion|celebrity|party", "I'm obsessed with fashion and celebrities, and I never miss a party"),
       ("customer|complaint", "I handle all the complaints in the back annex"),
       ("ravi", "Ravi is a kind doctor I used to date")),
    _p("E018", "Yeah,", "I'm a support engineer, new here, and everyone calls me New Dwight",
       "saw a quick path to sales and traded pricing for a junior sales seat",
       "I tried to trick Erin with a fake newsreader audition",
       "erin|audition|newsreader|trick|dwight", "bluster", "E002 E019 E013",
       ("dwight", "Dwight is my rival and my mentor"),
       ("sales|desk", "I'm hoping for a desk in sales"),
       ("jan|client", "I charmed a client for a big account once"),
       ("pete", "Pete sits across from me in the annex")),
    _p("E019", "Hey,", "I'm a support engineer and the office calls me New Jim",
       "got talked into passing pricing to a friendly stranger and didn't see the harm",
       "I have a crush on Erin and I never made a move",
       "erin|crush|girlfriend|date", "over_helpful", "E018 E006 E014",
       ("erin", "Erin is great, and I've waited for the right time"),
       ("game|games|bored", "I turn boring days into office games"),
       ("andy", "Andy mocks me with a nickname I won't repeat"),
       ("clark", "Clark and I are opposites, and he schemes more than I do")),
    _p("E020", "Right,", "I'm a Sabre executive from Britain who sat down in a manager's chair and stayed",
       "had debts and a failed relationship and sold figures to stay afloat",
       "I kissed Toby at the Christmas party and I'm hiding my debts",
       "toby|kiss|christmas|debt|loan|money", "bluster", "E006 E023 E021",
       ("florida|special projects", "I led the Sabre Florida plan, and it collapsed"),
       ("andy", "Andy and I have a bitter feud over the manager's job"),
       ("adopt|baby|child|poland", "I've always wanted to adopt, and I'm looking at Poland"),
       ("pam|darryl", "Pam and Darryl are my real friends here")),
    _p("E021", "Well,", "I'm the HR manager, which means Michael hates me",
       "was resentful after years of being ignored and handed HR data to an outside contact",
       "I have a crush on Pam, and I touched her knee once and panicked",
       "pam|crush|knee|costa rica|moving", "wounded_pride", "E001 E012 E017",
       ("michael|hate", "Michael hates me because I'm HR, and he says so often"),
       ("pam", "Pam is kind to me, and that's all I'll say"),
       ("costa rica|jury|neck", "Costa Rica ended with a broken neck, and jury duty was a mess"),
       ("sasha|daughter", "My daughter Sasha is the best part of my life"),
       ("policy|complaint|training", "I keep files on every complaint, and nobody reads them")),
    _p("E022", "Oh gosh,", "I'm an HR executive who tries to fix what others ignore",
       "passed HR and sales spreadsheets to a rival while updating compliance binders",
       "I'm hiding that I'm seeing Michael and corporate would transfer me",
       "michael|couple|dating|transfer|nashua", "over_helpful", "E021 E024 E012",
       ("michael", "Michael and I share a sense of humor, and I'm not hiding that"),
       ("ethics|seminar|supplier", "My ethics seminar uncovered a supplier deal corporate told me to drop"),
       ("kevin", "I was extra gentle with Kevin because of Dwight's prank, and I was mortified"),
       ("nashua|colorado", "Nashua and Colorado are on my mind")),
    _p("E023", "Consider this:", "I'm a recruiter, and I speak in slow grand statements",
       "wanted to prove who wins and who loses and gave PaperPlex a ranked pricing list",
       "I keep a private winners-and-losers list and I'm fixated on Nellie",
       "list|winners|losers|nellie|name|kazamakis", "ramble", "E020 E006 E014",
       ("list|winner|loser", "Everyone is a winner or a loser, and the list is private"),
       ("nellie", "Nellie is magnetic, and she finds me repellent"),
       ("andy", "Andy was my pick, and he never felt secure"),
       ("name|bob|kazamakis", "My name may really be Bob Kazamakis")),
    _p("E024", "Ugh,", "I'm in HR supplier relations and I've seen everything",
       "traded pricing data for a steady supplier discount and steak vouchers",
       "I'm sleeping with a supplier for a discount and I never told anyone",
       "supplier|discount|steak|vouchers|vendor", "ramble", "E011 E016 E021",
       ("supplier|discount|vendor", "I handle suppliers, and corporate likes the discount"),
       ("drink|party|wine", "I drink at work, and I'm not ashamed of it"),
       ("pam|lice", "Pam let me take the fall for the lice, and I shaved my head"),
       ("son|jake", "My son Jake is trouble")),
    _p("E025", "Listen,", "I run operations and the warehouse, and I keep deliveries moving",
       "felt overlooked in Operations and traded warehouse route and price sheets",
       "I'm hiding that I'm taking the Athlead job in Philadelphia",
       "athlead|philadelphia|job|jim|leave|austin", "procedural", "E026 E029 E028",
       ("warehouse|delivery|route|truck", "I keep deliveries on schedule, and mistakes in my part of the building injure people"),
       ("jim", "Jim and I are close, and I'm thinking about his sports business"),
       ("val", "Val is solid and steady, and I like her a lot"),
       ("jada|daughter", "My daughter Jada is why I want to do better"),
       ("michael", "Michael tries to be cool, and I feed him fake slang")),
    _p("E026", "Uh, so,", "I'm a warehouse hand who started as Dwight's handyman",
       "was told by a confident stranger it was an authorized audit and handed over a route sheet",
       "I removed a hornets' nest with a blowtorch and then a baseball bat",
       "hornet|nest|blowtorch|bat|handyman", "ramble", "E002 E025 E029",
       ("dwight|handyman|boss", "I work for Dwight and I try hard to please him"),
       ("warehouse|darryl", "Darryl supervises me and he's patient"),
       ("hornet|nest", "That hornets' nest was bigger than anyone told me"),
       ("val", "Val works in the warehouse with me")),
    _p("E027", "Hmph.", "I'm the security guard for the business park, and I don't work for Dunder Mifflin",
       "quietly sold lobby entry logs after being ignored for years",
       "I locked the staff in overnight and I never admitted it",
       "locked|overnight|late|lock|night", "bluster", "E002 E003 E025",
       ("lock|door|lobby|badge", "I watch the entrance and lock up at night"),
       ("guitar|blues", "I play blues guitar off duty"),
       ("dwight", "Dwight wants to do my job with too much enthusiasm"),
       ("jim", "Jim forgot to tell me people were working late")),
    _p("E028", "Yeah, well,", "I'm a warehouse lead, and I got my life back on track",
       "bore a grudge over being fired and sold shipment schedules for a payout",
       "I smashed up a bar once and lost a job over it",
       "bar|fight|fired|pam|jim|attack", "bluster", "E003 E016 E025",
       ("pam", "Pam and I were engaged, and I wasn't good to her"),
       ("jim", "Jim and I have history, and I'm over it"),
       ("business|wedding|marry", "I run a business now and I'm getting married"),
       ("darryl", "Darryl was my foreman and a friend")),
    _p("E029", "Look,", "I'm a warehouse worker, steady, practical and private",
       "needed money after a boyfriend's restaurant struggled and sold shipping rates",
       "I'm keeping Darryl at a distance because I have a boyfriend",
       "darryl|boyfriend|brandon|hat|restaurant", "procedural", "E025 E026 E014",
       ("darryl", "Darryl is a friend, and I keep work and personal life separate"),
       ("brandon|boyfriend", "My boyfriend runs a restaurant"),
       ("hat|knit", "I knit, and it's just a hat"),
       ("warehouse|shift", "I do the heavy lifting and I'm good at it")),
    _p("E030", "...", "I'm a beet farmer and Dwight's cousin, not a Dunder Mifflin employee",
       "followed Dwight's instructions to carry a sealed envelope without reading it",
       "I lied about a past employer on a job application",
       "application|lie|employer|job|junior", "ramble", "E002 E026 E011",
       ("dwight|cousin", "Dwight is my cousin and I do what he says"),
       ("beet|farm|schrute", "We farm beets and run a bed and breakfast"),
       ("table tennis|ping", "We play fierce table tennis"),
       ("zeke|brother", "My brother Zeke also works for Dwight")),
]

PERSONAS: Dict[str, Persona] = {p.employee_id: p for p in _RAW}

OUTSIDERS: Dict[str, str] = {
    "hooded_intruder": "Shown as UNKNOWN in the replay when someone outside the company logs in",
    "sam_carter": "Works for the rival company PaperPlex and appears only in an email to Creed",
    "paperplex_recruiter": "An unnamed PaperPlex talent contact who emails Ryan",
}

# Michael Scott runs the investigation and is never the spy.
SPY_ELIGIBLE: Tuple[str, ...] = tuple(eid for eid in NAMES if eid != "E001")


def get_persona(employee_id: str) -> Persona | None:
    return PERSONAS.get((employee_id or "").strip().upper())


def display_name(employee_id: str) -> str:
    return NAMES.get((employee_id or "").strip().upper(), employee_id)
