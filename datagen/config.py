"""Static configuration for the Dunder Mifflin synthetic data generator."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30))
START = date(2026, 11, 16)
END = date(2026, 12, 15)

OFFICE_LOCATION = "Bengaluru Office"
COMPANY_DOMAIN = "dundermifflin.example"
BACKUP_DOMAIN = "backup.dundermifflin.example"
PAPERPLEX_DOMAIN = "paperplex.example"
PHISH_DOMAIN = "dundermifflin-helpdesk.example"
LEAK_DOMAIN = "paper-share-drop.example"

DEPARTMENTS = ["Sales", "Finance", "IT", "HR", "Operations"]

# (name, department, role) - 100% Dunder Mifflin / The Office cast
EMPLOYEES: list[tuple[str, str, str]] = [
    ("Michael Scott", "Sales", "Sales Manager"),            # E001  (D-1 decoy)
    ("Dwight Schrute", "Sales", "Sales Representative"),    # E002
    ("Jim Halpert", "Sales", "Sales Representative"),       # E003
    ("Phyllis Vance", "Sales", "Sales Representative"),     # E004  (hotel login)
    ("Stanley Hudson", "Sales", "Sales Representative"),    # E005
    ("Andy Bernard", "Sales", "Sales Representative"),      # E006
    ("Ryan Howard", "Sales", "Sales Representative"),       # E007  (GT-1)
    ("Karen Filippelli", "Sales", "Sales Representative"),  # E008
    ("Oscar Martinez", "Finance", "Senior Accountant"),     # E009
    ("Angela Martin", "Finance", "Finance Manager"),        # E010
    ("Creed Bratton", "Finance", "Finance Analyst"),        # E011  (GT-2)
    ("Kevin Malone", "Finance", "Accountant"),              # E012  (works late once)
    ("Erin Hannon", "Finance", "Finance Analyst"),          # E013
    ("Gabe Lewis", "Finance", "Accountant"),                # E014
    ("Nick Figuero", "IT", "IT Administrator"),             # E015
    ("Pam Beesly", "IT", "IT Administrator"),               # E016  (GT-3)
    ("Kelly Kapoor", "IT", "Systems Engineer"),             # E017
    ("Clark Green", "IT", "Support Engineer"),              # E018
    ("Pete Miller", "IT", "Support Engineer"),              # E019
    ("Nellie Bertram", "IT", "Systems Engineer"),           # E020
    ("Toby Flenderson", "HR", "HR Manager"),                # E021
    ("Holly Flax", "HR", "HR Executive"),                   # E022
    ("Robert California", "HR", "Recruiter"),               # E023
    ("Meredith Palmer", "HR", "HR Executive"),              # E024  (personal email, harmless)
    ("Darryl Philbin", "Operations", "Operations Manager"), # E025
    ("Nate Nickerson", "Operations", "Operations Executive"), # E026
    ("Hank Tate", "Operations", "Logistics Coordinator"),   # E027  (D-2 big backup device)
    ("Roy Anderson", "Operations", "Warehouse Lead"),       # E028
    ("Val Johnson", "Operations", "Operations Executive"),  # E029
    ("Mose Schrute", "Operations", "Logistics Coordinator"), # E030
]

# Named actors in the planted scenarios and oddities.
E_SALES_MANAGER = "E001"
E_HOTEL = "E004"
E_RESIGNER = "E007"
E_FINANCE_THIEF = "E011"
E_LATE = "E012"
E_ADMIN = "E016"
E_PERSONAL_MAIL = "E024"
E_BACKUP_BIG = "E027"
RESIGNATION_DATE = date(2026, 12, 6)
D1_DAY = date(2026, 12, 2)
D2_DAY = date(2026, 12, 8)
GT1_DAY = date(2026, 12, 3)
GT2_DAY = date(2026, 12, 7)
GT3_DAY = date(2026, 12, 5)
GT1_CLUE_DAY = date(2026, 11, 27)
GT2_CLUE_DAY = date(2026, 12, 5)
GT3_CLUE_DAY = date(2026, 12, 4)
WEEKEND_WORKERS = {"E002", "E010", "E018", "E026"}
EVENING_WORKERS = {"E002", "E009", "E013", "E017", "E025"}
REGISTERED_USB_OWNERS = {"E010", "E015", "E025", "E026"}


@dataclass(frozen=True)
class Folder:
    prefix: str
    sensitivity: str
    count: int
    stem: str
    ext: str


FOLDERS: dict[str, list[Folder]] = {
    "Sales": [
        Folder("/sales/clients/", "confidential", 400, "client", "xlsx"),
        Folder("/sales/pricing/", "confidential", 120, "price_sheet", "xlsx"),
        Folder("/sales/leads/", "internal", 80, "lead_notes", "docx"),
        Folder("/sales/reports/", "internal", 60, "weekly_report", "pdf"),
    ],
    "Finance": [
        Folder("/finance/bid-2026/", "confidential", 150, "bid_costing", "xlsx"),
        Folder("/finance/payroll/", "confidential", 40, "payroll", "xlsx"),
        Folder("/finance/ledger/", "internal", 120, "ledger", "xlsx"),
        Folder("/finance/invoices/", "internal", 150, "invoice", "pdf"),
    ],
    "IT": [
        Folder("/it/configs/", "confidential", 40, "server_config", "yaml"),
        Folder("/it/runbooks/", "internal", 60, "runbook", "md"),
        Folder("/it/tickets/", "internal", 200, "ticket", "txt"),
    ],
    "HR": [
        Folder("/hr/records/", "confidential", 60, "employee_record", "pdf"),
        Folder("/hr/policies/", "internal", 40, "policy", "pdf"),
        Folder("/hr/recruiting/", "internal", 80, "candidate", "docx"),
    ],
    "Operations": [
        Folder("/ops/inventory/", "internal", 100, "inventory", "xlsx"),
        Folder("/ops/logistics/", "internal", 100, "shipment", "xlsx"),
        Folder("/ops/vendors/", "internal", 40, "vendor_contract", "pdf"),
    ],
}
SHARED_FOLDERS = [
    Folder("/public/handbook/", "public", 30, "handbook", "pdf"),
    Folder("/public/marketing/", "public", 40, "brochure", "pdf"),
    Folder("/shared/templates/", "internal", 40, "template", "docx"),
]
# Roles that legitimately touch confidential folders of their own department.
CONF_ROLES_KEYWORDS = ("Sales", "Finance", "Accountant", "Analyst", "Administrator", "HR Manager", "Manager")

NORMAL_DOMAINS = [
    ("outlook.office365.example", 443),
    ("github.example", 443),
    ("slack.example", 443),
    ("google.example", 443),
    ("teams.office365.example", 443),
]
CLIENT_DOMAINS = ["scrantonbiz.example", "vancepaper.example", "lackawanna.example", "staplerco.example", "primestationery.example"]
