"""Synthetic labelled questions for the intent router, with group-wise train/validation splits.

Validation questions come from *cores that never appear in training*, and ``ADVERSARIAL`` is a hand-written
paraphrase set that shares no template with the grammar, so scores measure generalization, not memorization.
"""

from __future__ import annotations

import random
from typing import Dict, List, Tuple

INTENTS = ("intro", "whereabouts", "mail", "who_guess", "coworker", "accusation", "evidence_confront", "small_talk", "world_lore", "other")
NAMES = ["Dwight", "Jim", "Pam", "Angela", "Oscar", "Kevin", "Stanley", "Creed", "Toby", "Ryan", "Andy", "Kelly", "Meredith", "Darryl"]

CORES: Dict[str, List[str]] = {
    "intro": ["what's your name", "who are you", "what do you do here", "tell me about your job", "what is your role", "which department are you in",
              "remind me what you do", "introduce yourself", "what's your position at the branch", "what do you actually do all day", "state your name and title",
              "what team are you on"],
    "whereabouts": ["where were you on the night of the alert", "what were you doing last night", "do you have an alibi", "who were you with that evening",
                    "were you in the office after hours", "why were you here so late", "explain where you were around midnight", "where did you go after work",
                    "what time did you leave the office", "can anyone confirm where you were", "were you at your desk at night", "walk me through your evening"],
    "mail": ["what did you email recently", "who did you send that message to", "why did you send that attachment", "what was in the mail you sent",
             "show me your outbox", "did you forward anything to an outside address", "tell me about the email to paperplex", "why is there a personal address in your sent mail",
             "what was in the zip file you attached", "who was that email for", "explain the message you wrote last night", "why did you mail a zip to a personal inbox"],
    "who_guess": ["who do you think leaked it", "who is the spy in your opinion", "if you had to guess who is the mole", "who could have done this", "whom do you suspect",
                  "any theory on who did it", "who do you think is behind this", "name the person you suspect", "who looks guilty to you", "who would sell us out"],
    "coworker": ["what do you think of {n}", "tell me about {n}", "is {n} trustworthy", "how well do you know {n}", "did {n} seem odd lately", "what's {n} like to work with",
                 "do you trust {n}", "have you noticed anything about {n}", "how are things between you and {n}", "what's your history with {n}"],
    "accusation": ["did you leak the pricing", "you sold us out", "admit it you are the spy", "it was you wasn't it", "are you the mole", "you gave paperplex the numbers",
                   "confess right now", "you are the one who leaked the bid", "did you give our prices to the rival", "own up, you stole the data"],
    "evidence_confront": ["the log shows a usb copy at {t}", "explain the download of {f}", "why does the log say you uploaded to {d}", "i have the timeline here, you copied files at {t}",
                          "explain this unregistered usb {s}", "the network log shows a transfer to {d}", "you opened {f} at {t}, explain that", "what were you doing with {s} at {t}"],
    "small_talk": ["how was your week", "do you like the new coffee machine", "what's for lunch", "nice weather today", "how are you", "did you watch the game",
                   "how's the family", "what do you think about the hawaii retreat", "any plans for the weekend", "how's the commute", "is the office too cold for you", "how are things going"],
    "world_lore": ["why did the stock drop", "what happened with paperplex", "tell me about the stapler in jello", "what about the fake helpdesk password notice",
                   "why is michael so tense", "what is going on with the share price", "how did paperplex get our numbers", "what's the story with the jello prank",
                   "why did our shares fall so fast", "what do you know about the rival company"],
    "other": ["what's the parking permit situation", "do you have the quarterly forms", "which printer is jammed", "can you open the window", "how many reams are in a box",
              "what is the capital of france", "where is the stapler refill kept", "when does the vending machine get restocked", "can you recommend a good accountant",
              "what's the wifi password policy for guests", "is the conference room free", "do you know a good plumber"],
}
LEADS = ["", "", "", "so, ", "okay, ", "quick question: ", "hey, ", "before we go on, ", "tell me, ", "um ", "right, "]
TAILS = ["", "", "?", "?", " exactly?", " again?", " please", " honestly?", " right now?"]
FILLS = {"t": ["01:42", "23:18", "03:11", "02:08"], "f": ["scranton_pricing_matrix_v2.xlsx", "dunder_q4_rebate_tier.csv", "lackawanna_renewal_rates.xlsx"],
         "d": ["relay.paperplex.example", "drop.paperplex.example", "vault.paperplex.example"], "s": ["USB-MYST-409", "USB-LEX-882", "USB-SANDISK-731"]}

ADVERSARIAL: List[Tuple[str, str]] = [
    ("and you are, again?", "intro"), ("give me your job title", "intro"), ("what is it exactly that you do around here", "intro"),
    ("which desk is yours and what's it for", "intro"), ("i forgot, what's your name", "intro"),
    ("where did you disappear to that night", "whereabouts"), ("were you around when the alarm went off", "whereabouts"), ("how did you spend the late hours that day", "whereabouts"),
    ("can you prove you were home", "whereabouts"), ("what were you up to after dark", "whereabouts"),
    ("what's in your sent folder", "mail"), ("did you write to anyone outside the company", "mail"), ("why did a zip leave your private inbox", "mail"),
    ("tell me about that late message with the attachment", "mail"), ("who received your note about the pricing", "mail"),
    ("who is your top suspect", "who_guess"), ("who in this office would do something like this", "who_guess"), ("any idea who the traitor is", "who_guess"),
    ("point me at the culprit", "who_guess"), ("who would you blame", "who_guess"),
    ("what's up with Dwight lately", "coworker"), ("would you trust Pam with a secret", "coworker"), ("is Kevin hiding something", "coworker"), ("describe Angela for me", "coworker"),
    ("you were the one, weren't you", "accusation"), ("just admit you passed our numbers to them", "accusation"), ("you betrayed this branch", "accusation"), ("come clean about the leak", "accusation"),
    ("the logs say a thumb drive was plugged in at 01:55", "evidence_confront"), ("explain the upload to relay.paperplex.example", "evidence_confront"), ("this download of the pricing matrix has your name on it", "evidence_confront"),
    ("what a week it has been", "small_talk"), ("seen any good shows lately", "small_talk"), ("is it just me or is it freezing in here", "small_talk"), ("busy day today?", "small_talk"),
    ("what's behind the share price collapse", "world_lore"), ("how does paperplex know our margins", "world_lore"), ("tell me what happened with the jello", "world_lore"), ("why has the boss been so on edge", "world_lore"),
    ("who restocks the toner", "other"), ("how many staples fit in a box", "other"), ("is the elevator broken", "other"), ("what time does the post office close", "other"),
]


SYN = {
    "leak": ["leak", "expose", "pass along", "hand over", "give away"], "leaked": ["leaked", "exposed", "passed on", "handed over"],
    "spy": ["spy", "mole", "traitor", "rat", "insider"], "mole": ["mole", "spy", "traitor"], "email": ["email", "mail", "message", "note"],
    "send": ["send", "write", "forward", "fire off"], "sent": ["sent", "wrote", "forwarded"], "attachment": ["attachment", "zip", "file", "archive"],
    "night": ["night", "evening", "late hours", "after dark"], "late": ["late", "after hours", "past midnight"], "office": ["office", "branch", "building", "floor"],
    "think": ["think", "reckon", "believe", "guess"], "suspect": ["suspect", "blame", "distrust", "point at"], "do": ["do", "handle", "own"],
    "job": ["job", "role", "work", "position"], "name": ["name", "title"], "explain": ["explain", "justify", "account for", "tell me about"],
    "tell me about": ["tell me about", "describe", "what's the deal with", "talk to me about"], "stock": ["stock", "share price", "shares"],
    "where": ["where", "in what place"], "week": ["week", "day", "morning"], "drop": ["drop", "fall", "crash", "tank"],
}


def _paraphrase(core: str, rng: random.Random) -> str:
    out = core
    for k, vals in SYN.items():
        if k in out and rng.random() < 0.6:
            out = out.replace(k, rng.choice(vals), 1)
    return out


def _fill(core: str, rng: random.Random) -> str:
    if "{n}" in core:
        core = core.replace("{n}", rng.choice(NAMES))
    for k, vals in FILLS.items():
        core = core.replace("{" + k + "}", rng.choice(vals))
    return core


def _noisy(text: str, rng: random.Random) -> str:
    r = rng.random()
    if r < 0.15 and len(text) > 6:
        i = rng.randrange(1, len(text) - 2)
        text = text[:i] + text[i + 1] + text[i] + text[i + 2:]
    elif r < 0.25:
        text = text.upper() if rng.random() < 0.5 else text.capitalize()
    return text


def build(seed: int = 0, per_core: int = 60) -> Tuple[List[Tuple[str, int]], List[Tuple[str, int]], List[Tuple[str, int]]]:
    """Return ``(train, val, adversarial)`` lists of ``(text, intent_index)``. Val cores are never in train."""
    rng = random.Random(seed)
    train: List[Tuple[str, int]] = []
    val: List[Tuple[str, int]] = []
    for ix, name in enumerate(INTENTS):
        cores = list(CORES[name])
        rng.shuffle(cores)
        cut = max(2, int(len(cores) * 0.25))
        val_cores, train_cores = cores[:cut], cores[cut:]
        for bucket, cs, n in ((train, train_cores, per_core), (val, val_cores, 6)):
            for core in cs:
                for _ in range(n):
                    q = rng.choice(LEADS) + _fill(_paraphrase(core, rng), rng) + rng.choice(TAILS)
                    bucket.append((_noisy(q, rng), ix))
    adv = [(t, INTENTS.index(lab)) for t, lab in ADVERSARIAL]
    rng.shuffle(train)
    return train, val, adv
