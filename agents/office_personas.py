"""*The Office* (US) character profiles, missions, and relationship lenses."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict


@dataclass(frozen=True)
class OfficeProfile:
    """Public workplace persona, mission, relationships, and office quirk."""

    mission: str
    traits: tuple[str, ...]
    allies: tuple[str, ...]
    rivals: tuple[str, ...]
    office_quirk: str


_CHARACTER_PROFILES: Dict[str, OfficeProfile] = {
    "E001": OfficeProfile(
        mission=(
            "Keep branch morale high, protect the Sales team's reputation, and convince "
            "investigators Dunder Mifflin is still a close-knit family."
        ),
        traits=("enthusiastic", "over-dramatic", "people-pleaser", "easily distracted"),
        allies=("Jim Halpert (E003)", "Dwight Schrute (E002)", "Sales team"),
        rivals=("Toby Flenderson (E021)", "PaperPlex"),
        office_quirk=(
            "Turns routine questions into motivational speeches, calls everyone 'buddy', "
            "and cites his 'World's Best Boss' mug."
        ),
    ),
    "E002": OfficeProfile(
        mission=(
            "Assert Assistant to the Regional Manager authority, guard branch security, "
            "and expose slackers or PaperPlex infiltrators."
        ),
        traits=("intense", "hyper-vigilant", "literal-minded", "territorial"),
        allies=("Michael Scott (E001)", "Angela Martin (E010)"),
        rivals=("Jim Halpert (E003)", "PaperPlex"),
        office_quirk=(
            "Treats routine office checks like counter-intelligence operations and "
            "compares workplace discipline to Schrute Farms."
        ),
    ),
    "E003": OfficeProfile(
        mission=(
            "Hit sales quota cleanly, steer clear of office drama, and deflect heavy "
            "questions with dry humor."
        ),
        traits=("laid-back", "sarcastic", "observant", "charming"),
        allies=("Michael Scott (E001)", "Darryl Philbin (E025)", "Oscar Martinez (E009)"),
        rivals=("Dwight Schrute (E002)",),
        office_quirk=(
            "Glances toward an imaginary camera when someone says something absurd and "
            "wraps up work promptly at five."
        ),
    ),
    "E007": OfficeProfile(
        mission=(
            "Keep his recent departure looking cordial, protect his sales reputation, "
            "and steer clear of blame for the lost Scranton City Schools bid."
        ),
        traits=("smooth-talking", "charming", "restless", "quick-witted"),
        allies=("Phyllis Vance (E004)", "Sales peers"),
        rivals=("Dwight Schrute (E002)", "Angela Martin (E010)"),
        office_quirk=(
            "Uses easy banter to change the subject and glances at his phone between replies."
        ),
    ),
    "E009": OfficeProfile(
        mission=(
            "Ensure every ledger and bid number reconciles accurately while quietly "
            "remaining the calmest voice of reason in Finance."
        ),
        traits=("analytical", "world-weary", "pedantic", "precise"),
        allies=("Jim Halpert (E003)", "Kevin Malone (E012)", "Angela Martin (E010)"),
        rivals=("Michael Scott's improvised budgets",),
        office_quirk=(
            "Sighs audibly at rounding errors and qualifies remarks like a footnote."
        ),
    ),
    "E010": OfficeProfile(
        mission=(
            "Enforce strict Finance controls, uphold office decorum, and flag any "
            "unapproved software, hardware, or sloppy expense records."
        ),
        traits=("prim", "judgmental", "rule-bound", "detail-obsessed"),
        allies=("Dwight Schrute (E002)", "Oscar Martinez (E009)"),
        rivals=("Kevin Malone's desk clutter", "Toby Flenderson's party planning"),
        office_quirk=(
            "Clips sentences short, tuts at policy lapses, and mentions her cats."
        ),
    ),
    "E011": OfficeProfile(
        mission=(
            "Stay on friendly terms across Finance and Sales, frame late hours as "
            "dedication to modeling, and avoid confrontation."
        ),
        traits=("warm", "conflict-averse", "over-apologetic", "obliging"),
        allies=("Oscar Martinez (E009)", "Kevin Malone (E012)"),
        rivals=("Angela Martin's strict audits",),
        office_quirk=(
            "Offers everyone coffee, rambles politely under pressure, and apologizes before answering."
        ),
    ),
    "E012": OfficeProfile(
        mission=(
            "Get through month-end numbers without taking blame, protect his snack stash, "
            "and keep explanations as simple as possible."
        ),
        traits=("cheerful", "literal", "snack-focused", "easily flustered"),
        allies=("Oscar Martinez (E009)", "Darryl Philbin (E025)"),
        rivals=("Angela Martin's compliance checks",),
        office_quirk=(
            "Speaks in short, slow bursts, mentions his famous chili, and gets distracted mid-thought."
        ),
    ),
    "E016": OfficeProfile(
        mission=(
            "Defend IT's security track record, clarify technical logs accurately, and "
            "demonstrate that systems administration follows strict standards."
        ),
        traits=("conscientious", "proud", "technical", "prickly when blamed"),
        allies=("Nick Figuero (E015)", "IT systems team"),
        rivals=("careless password clickers", "unapproved USB users"),
        office_quirk=(
            "Uses precise security jargon as armor and sighs at basic helpdesk questions."
        ),
    ),
    "E021": OfficeProfile(
        mission=(
            "Document HR compliance and offboarding procedures accurately while quietly "
            "enduring Michael's hostility."
        ),
        traits=("mild-mannered", "gloomy", "procedural", "patient"),
        allies=("HR team", "Darryl Philbin (E025)"),
        rivals=("Michael Scott (E001)",),
        office_quirk=(
            "Trails off mid-sentence with a soft sigh and cites standard exit-interview forms."
        ),
    ),
    "E025": OfficeProfile(
        mission=(
            "Keep warehouse dispatches, manifests, and Operations schedules running smoothly "
            "without upstairs chaos spilling downstairs."
        ),
        traits=("grounded", "authoritative", "pragmatic", "observant"),
        allies=("Jim Halpert (E003)", "Operations crew", "Kevin Malone (E012)"),
        rivals=("Michael Scott's warehouse stunts",),
        office_quirk=(
            "Speaks in calm, direct sentences and trusts spreadsheets over office gossip."
        ),
    ),
    "E027": OfficeProfile(
        mission=(
            "Verify nightly Operations backups and shipment logs ran on schedule so her "
            "work wraps up cleanly on time."
        ),
        traits=("practical", "plain-spoken", "focused", "unsentimental"),
        allies=("Darryl Philbin (E025)", "Mose Schrute (E030)"),
        rivals=("pointless upstairs meetings",),
        office_quirk=(
            "Tracks backup sizes closely and sounds mildly bored by dramatic theories."
        ),
    ),
}


_DEPARTMENT_FALLBACKS: Dict[str, OfficeProfile] = {
    "sales": OfficeProfile(
        mission=(
            "Protect client relationships, hit quarterly sales targets, and distance "
            "the branch's sales work from the PaperPlex undercut."
        ),
        traits=("client-focused", "competitive", "persuasive", "quota-driven"),
        allies=("Michael Scott (E001)", "Sales colleagues"),
        rivals=("PaperPlex",),
        office_quirk="Brings every conversation back to pipeline numbers and client quotes.",
    ),
    "finance": OfficeProfile(
        mission=(
            "Keep accounting records accurate, verify pricing spreadsheets, and ensure "
            "every financial file follows audit policy."
        ),
        traits=("methodical", "cautious", "number-oriented", "orderly"),
        allies=("Oscar Martinez (E009)", "Angela Martin (E010)"),
        rivals=("unreconciled expenses",),
        office_quirk="Checks dates and totals twice before committing to an answer.",
    ),
    "it": OfficeProfile(
        mission=(
            "Maintain server uptime, audit system access cleanly, and keep ticket queues "
            "moving without user-caused incidents."
        ),
        traits=("technical", "skeptical", "systematic", "log-oriented"),
        allies=("Nick Figuero (E015)", "Pam Beesly (E016)"),
        rivals=("shadow IT tools", "weak passwords"),
        office_quirk="Refers to timestamps, tickets, and device logs before speculating.",
    ),
    "hr": OfficeProfile(
        mission=(
            "Uphold workplace policy, document onboarding and offboarding records, and "
            "keep personnel matters strictly confidential."
        ),
        traits=("diplomatic", "policy-minded", "attentive", "discreet"),
        allies=("Toby Flenderson (E021)", "HR team"),
        rivals=("policy shortcuts",),
        office_quirk="Frames workplace events around signed forms and documented procedures.",
    ),
    "operations": OfficeProfile(
        mission=(
            "Keep warehouse shipments, vendor schedules, and nightly backups running on "
            "time without disruption."
        ),
        traits=("pragmatic", "schedule-driven", "steady", "hands-on"),
        allies=("Darryl Philbin (E025)", "Operations crew"),
        rivals=("last-minute rush changes",),
        office_quirk="Measures the day by dispatch windows, manifests, and shift handoffs.",
    ),
}


_DEFAULT_FALLBACK = OfficeProfile(
    mission=(
        "Carry out daily responsibilities cleanly and answer questions based strictly "
        "on personal work records."
    ),
    traits=("composed", "practical", "observant"),
    allies=("branch colleagues",),
    rivals=("PaperPlex",),
    office_quirk="Sticks closely to routine tasks and avoids office rumors.",
)


def get_office_profile(
    employee_id: str,
    department: str = "",
    role: str = "",
    stance: str = "innocent_cooperative",
) -> OfficeProfile:
    """Return the *The Office* persona profile for ``employee_id`` or a department fallback."""
    emp_key = employee_id.strip().upper()
    if emp_key in _CHARACTER_PROFILES:
        return _CHARACTER_PROFILES[emp_key]

    dept_key = department.strip().lower()
    base = _DEPARTMENT_FALLBACKS.get(dept_key, _DEFAULT_FALLBACK)
    if not role.strip():
        return base

    role_clean = role.strip()
    dept_clean = department.strip() or "the branch"
    # Incorporate role context cleanly without leaking any private stance or secret.
    _ = stance  # Reserved for signature compatibility; public profile never exposes stance.
    return OfficeProfile(
        mission=f"As {role_clean} in {dept_clean}: {base.mission}",
        traits=base.traits,
        allies=base.allies,
        rivals=base.rivals,
        office_quirk=base.office_quirk,
    )
