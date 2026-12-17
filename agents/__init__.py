"""AI suspect interrogation package for Branch Shield Forensics."""

from agents.email_explainer import explain_email
from agents.suspect import answer

__all__ = ["answer", "explain_email"]
