"""AI suspect interrogation package for Branch Shield Forensics."""

from agents.email_explainer import explain_email
from agents.suspect import answer, get_agent_profile, run_inter_agent_chatter

__all__ = ["answer", "explain_email", "get_agent_profile", "run_inter_agent_chatter"]
