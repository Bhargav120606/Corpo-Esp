"""Domain registry (domains.csv): what an investigator could look up about each domain.

`note_public` is a public WHOIS style remark. It never says whether a domain is malicious.
"""
from __future__ import annotations

COLUMNS = ["domain", "registered_date", "registrar", "note_public"]

# The two look-alike domains were registered 3 days before they were first used (1 Dec for the 4 Dec
# campaign, 5 Dec for the 8 Dec CEO fraud) and use the same registrar and name servers as paperplex.example.
DOMAINS: list[tuple[str, str, str, str]] = [
    ("dundermifflin.example", "2012-03-14", "CorpDomains Inc", "Registered 14 Mar 2012. Owner: Dunder Mifflin Paper Company. Name servers: ns1.corpdomains.example"),
    ("dundermifflin-helpdesk.example", "2026-12-01", "NameBay Registrars",
     "Registered 1 Dec 2026. Owner hidden by privacy service. Name servers: ns1.fastlane-dns.example, shared with paperplex.example"),
    ("dundermifflin-corp.example", "2026-12-05", "NameBay Registrars",
     "Registered 5 Dec 2026. Owner hidden by privacy service. Name servers: ns1.fastlane-dns.example, shared with paperplex.example"),
    ("dundermifflin-ceo.example", "2026-12-05", "NameBay Registrars",
     "Registered 5 Dec 2026. Owner hidden by privacy service. Name servers: ns1.fastlane-dns.example"),
    ("paper-share-drop.example", "2026-12-02", "NameBay Registrars",
     "Registered 2 Dec 2026. Owner hidden by privacy service. Hosted in the same address block as dundermifflin-helpdesk.example"),
    ("staplerco.example", "2009-06-02", "CorpDomains Inc", "Registered 2 Jun 2009. Owner: StaplerCo Supplies Ltd. Long standing vendor of Dunder Mifflin"),
    ("paperplex.example", "2018-09-21", "NameBay Registrars",
     "Registered 21 Sep 2018. Owner: PaperPlex Ltd. Name servers: ns1.fastlane-dns.example"),
    ("primestationery.example", "2014-01-30", "CorpDomains Inc", "Registered 30 Jan 2014. Owner: Prime Stationery Pvt Ltd"),
    ("vancepaper.example", "2011-11-08", "GlobalReg", "Registered 8 Nov 2011. Owner: Vance Paper Supplies"),
    ("scrantonbiz.example", "2015-05-19", "GlobalReg", "Registered 19 May 2015. Owner: Scranton Business Council"),
    ("lackawanna.example", "2010-02-11", "GlobalReg", "Registered 11 Feb 2010. Owner: Lackawanna Distributors"),
    ("officedepotly.example", "2016-07-07", "GlobalReg", "Registered 7 Jul 2016. Owner: Officedepotly Retail"),
]


def domain_rows() -> list[dict]:
    return [dict(zip(COLUMNS, r)) for r in DOMAINS]
