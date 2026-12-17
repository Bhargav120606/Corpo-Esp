"""Transparent rule-based leak detectors."""

from __future__ import annotations

from datetime import timedelta

import pandas as pd

from detect.base import Alert, Detector
from detect.constants import is_approved_domain, is_company_email
from detect.features import compute_home_locations
from detect.loader import LogDataset

# Named tunable thresholds
AFTER_HOURS_DOWNLOAD_MIN_COUNT = 50
AFTER_HOURS_DOWNLOAD_START_HOUR = 22
AFTER_HOURS_DOWNLOAD_END_HOUR = 6

EXTERNAL_EMAIL_MIN_CONF_DOWNLOADS = 10
EXTERNAL_EMAIL_AFTER_HOURS_KB = 1000.0

USB_UNREGISTERED_MIN_MB = 200.0

AFTER_HOURS_PRINT_MIN_PAGES = 30
AFTER_HOURS_PRINT_START_HOUR = 19
AFTER_HOURS_PRINT_END_HOUR = 6

EXFIL_NETWORK_MIN_MB = 500.0

SUSPICIOUS_LOGIN_MIN_FAILURES = 3
SUSPICIOUS_LOGIN_WINDOW_HOURS = 4


def _severity_from_score(score: float) -> str:
    if score > 0.9:
        return "critical"
    if score > 0.75:
        return "high"
    if score > 0.5:
        return "medium"
    return "low"


class AfterHoursDownloadRule:
    """Detect bulk confidential file downloads between 22:00 and 06:00."""

    name = "rule_after_hours_download"
    detector_type = "rule"

    def detect(
        self, dataset: LogDataset, features: pd.DataFrame | None = None
    ) -> list[Alert]:
        fa = dataset.file_access
        if fa.empty:
            return []

        hours = fa["timestamp"].dt.hour
        mask = (
            (fa["sensitivity"] == "confidential")
            & (fa["action"] == "download")
            & ((hours >= AFTER_HOURS_DOWNLOAD_START_HOUR) | (hours < AFTER_HOURS_DOWNLOAD_END_HOUR))
        )
        sub = fa[mask].copy()
        if sub.empty:
            return []

        # Shift by -6h so an overnight session (22:00..05:59) groups together.
        sub["night_date"] = (sub["timestamp"] - timedelta(hours=6)).dt.strftime("%Y-%m-%d")

        alerts: list[Alert] = []
        for (emp_id, _night), grp in sub.groupby(["employee_id", "night_date"]):
            count = len(grp)
            if count < AFTER_HOURS_DOWNLOAD_MIN_COUNT:
                continue
            grp_sorted = grp.sort_values("timestamp")
            first_ts = grp_sorted["timestamp"].iloc[0]
            last_ts = grp_sorted["timestamp"].iloc[-1]
            score = min(0.99, 0.78 + 0.21 * min(1.0, (count - AFTER_HOURS_DOWNLOAD_MIN_COUNT) / 150.0))
            alerts.append(
                Alert(
                    detector=self.name,
                    detector_type=self.detector_type,
                    severity=_severity_from_score(score),
                    score=score,
                    employee_id=str(emp_id),
                    event_ids=grp_sorted["event_id"].astype(str).tolist(),
                    first_seen=first_ts.isoformat(),
                    last_seen=last_ts.isoformat(),
                    title=(
                        f"{count} confidential files downloaded between "
                        f"{first_ts.strftime('%H:%M')} and {last_ts.strftime('%H:%M')}"
                    ),
                    explanation=(
                        f"Employee {emp_id} downloaded {count} confidential files outside "
                        f"working hours ({AFTER_HOURS_DOWNLOAD_START_HOUR:02d}:00-"
                        f"{AFTER_HOURS_DOWNLOAD_END_HOUR:02d}:00)."
                    ),
                )
            )
        return alerts


class ExternalConfidentialEmailRule:
    """Detect outbound external emails with attachments after confidential file access."""

    name = "rule_external_confidential_email"
    detector_type = "rule"

    def detect(
        self, dataset: LogDataset, features: pd.DataFrame | None = None
    ) -> list[Alert]:
        em = dataset.emails
        fa = dataset.file_access
        if em.empty or fa.empty:
            return []

        personal_emails = dict(
            zip(
                dataset.employees["employee_id"].astype(str),
                dataset.employees["personal_email"].astype(str).str.strip().str.lower(),
            )
        )

        ext_mask = (
            (em["direction"] == "outbound")
            & (em["attachment_name"].str.strip() != "")
            & (~em["to_address"].apply(is_company_email))
        )
        ext_emails = em[ext_mask].copy()
        if ext_emails.empty:
            return []

        conf_fa = fa[fa["sensitivity"] == "confidential"].copy()
        if conf_fa.empty:
            return []

        ext_emails["date"] = ext_emails["timestamp"].dt.strftime("%Y-%m-%d")
        conf_fa["date"] = conf_fa["timestamp"].dt.strftime("%Y-%m-%d")

        alerts: list[Alert] = []
        for (emp_id, date_str), e_grp in ext_emails.groupby(["employee_id", "date"]):
            emp_conf = conf_fa[
                (conf_fa["employee_id"] == emp_id) & (conf_fa["date"] == date_str)
            ]
            if emp_conf.empty:
                continue

            e_sorted = e_grp.sort_values("timestamp")
            emp_personal = personal_emails.get(str(emp_id), "")

            # Match emails sent after confidential access that day, filtering out routine
            # business-hours vendor emails unless sent to personal email, after bulk
            # confidential downloads, or large after-hours attachments.
            matched_emails = []
            preceding_fa_ids: list[str] = []
            for _, erow in e_sorted.iterrows():
                prior_fa = emp_conf[emp_conf["timestamp"] <= erow["timestamp"]]
                if prior_fa.empty:
                    continue
                prior_downloads = prior_fa[prior_fa["action"] == "download"]
                to_addr = str(erow["to_address"]).strip().lower()
                is_personal = emp_personal != "" and to_addr == emp_personal
                is_after_hours = erow["timestamp"].hour < 8 or erow["timestamp"].hour >= 20
                is_large_after_hours = (
                    is_after_hours and float(erow["attachment_size_kb"]) >= EXTERNAL_EMAIL_AFTER_HOURS_KB
                )
                if (
                    is_personal
                    or len(prior_downloads) >= EXTERNAL_EMAIL_MIN_CONF_DOWNLOADS
                    or is_large_after_hours
                ):
                    matched_emails.append(erow)
                    preceding_fa_ids.extend(prior_fa["event_id"].astype(str).tolist())

            if not matched_emails:
                continue

            m_df = pd.DataFrame(matched_emails)
            sent_to_personal = any(
                addr.strip().lower() == emp_personal and emp_personal != ""
                for addr in m_df["to_address"].astype(str)
            )
            conf_count = len(set(preceding_fa_ids))
            after_hours = any((ts.hour < 8 or ts.hour >= 20) for ts in m_df["timestamp"])

            if sent_to_personal:
                score = 0.92
            elif conf_count >= EXTERNAL_EMAIL_MIN_CONF_DOWNLOADS or after_hours:
                score = 0.82
            else:
                score = 0.65

            all_event_ids = list(
                dict.fromkeys(
                    preceding_fa_ids[-20:] + m_df["event_id"].astype(str).tolist()
                )
            )
            first_ts = min(emp_conf["timestamp"].min(), m_df["timestamp"].min())
            last_ts = m_df["timestamp"].max()
            dest_desc = "their personal email" if sent_to_personal else "an external address"
            alerts.append(
                Alert(
                    detector=self.name,
                    detector_type=self.detector_type,
                    severity=_severity_from_score(score),
                    score=score,
                    employee_id=str(emp_id),
                    event_ids=all_event_ids,
                    first_seen=first_ts.isoformat(),
                    last_seen=last_ts.isoformat(),
                    title=f"{len(m_df)} external email(s) with attachments sent to {dest_desc}",
                    explanation=(
                        f"Employee {emp_id} sent {len(m_df)} outbound email(s) with attachments "
                        f"to {dest_desc} after accessing {conf_count} confidential file(s) on {date_str}."
                    ),
                )
            )
        return alerts


class UsbConfidentialCopyRule:
    """Detect large data copies (>200 MB) to unregistered USB devices."""

    name = "rule_usb_confidential_copy"
    detector_type = "rule"

    def detect(
        self, dataset: LogDataset, features: pd.DataFrame | None = None
    ) -> list[Alert]:
        usb = dataset.usb_events
        if usb.empty:
            return []

        unreg = usb[~usb["registered"]].copy()
        if unreg.empty:
            return []
        unreg["date"] = unreg["timestamp"].dt.strftime("%Y-%m-%d")

        alerts: list[Alert] = []
        for (emp_id, date_str), grp in unreg.groupby(["employee_id", "date"]):
            copies = grp[grp["action"] == "copy"]
            total_mb = float(copies["size_mb"].sum())
            if total_mb <= USB_UNREGISTERED_MIN_MB:
                continue

            grp_sorted = grp.sort_values("timestamp")
            first_ts = grp_sorted["timestamp"].iloc[0]
            last_ts = grp_sorted["timestamp"].iloc[-1]
            files_copied = int(copies["files_copied"].sum())
            score = min(0.98, 0.80 + 0.18 * min(1.0, (total_mb - USB_UNREGISTERED_MIN_MB) / 500.0))
            alerts.append(
                Alert(
                    detector=self.name,
                    detector_type=self.detector_type,
                    severity=_severity_from_score(score),
                    score=score,
                    employee_id=str(emp_id),
                    event_ids=grp_sorted["event_id"].astype(str).tolist(),
                    first_seen=first_ts.isoformat(),
                    last_seen=last_ts.isoformat(),
                    title=f"{total_mb:.0f} MB copied to unregistered USB on {date_str}",
                    explanation=(
                        f"Employee {emp_id} copied {files_copied} files ({total_mb:.1f} MB) "
                        f"to an unregistered USB drive on {date_str}."
                    ),
                )
            )
        return alerts


class AfterHoursPrintRule:
    """Detect 30+ pages of confidential printing after 19:00."""

    name = "rule_after_hours_print"
    detector_type = "rule"

    def detect(
        self, dataset: LogDataset, features: pd.DataFrame | None = None
    ) -> list[Alert]:
        pr = dataset.print_logs
        if pr.empty:
            return []

        hours = pr["timestamp"].dt.hour
        mask = (pr["sensitivity"] == "confidential") & (
            (hours >= AFTER_HOURS_PRINT_START_HOUR) | (hours < AFTER_HOURS_PRINT_END_HOUR)
        )
        sub = pr[mask].copy()
        if sub.empty:
            return []

        sub["night_date"] = (sub["timestamp"] - timedelta(hours=6)).dt.strftime("%Y-%m-%d")

        alerts: list[Alert] = []
        for (emp_id, _night), grp in sub.groupby(["employee_id", "night_date"]):
            total_pages = int(grp["pages"].sum())
            if total_pages < AFTER_HOURS_PRINT_MIN_PAGES:
                continue
            grp_sorted = grp.sort_values("timestamp")
            first_ts = grp_sorted["timestamp"].iloc[0]
            last_ts = grp_sorted["timestamp"].iloc[-1]
            score = min(0.95, 0.78 + 0.17 * min(1.0, (total_pages - AFTER_HOURS_PRINT_MIN_PAGES) / 70.0))
            alerts.append(
                Alert(
                    detector=self.name,
                    detector_type=self.detector_type,
                    severity=_severity_from_score(score),
                    score=score,
                    employee_id=str(emp_id),
                    event_ids=grp_sorted["event_id"].astype(str).tolist(),
                    first_seen=first_ts.isoformat(),
                    last_seen=last_ts.isoformat(),
                    title=f"{total_pages} confidential pages printed after hours",
                    explanation=(
                        f"Employee {emp_id} printed {total_pages} pages of confidential "
                        f"documents after {AFTER_HOURS_PRINT_START_HOUR:02d}:00."
                    ),
                )
            )
        return alerts


class ExfilNetworkRule:
    """Detect >500 MB outbound traffic to non-approved domains."""

    name = "rule_exfil_network"
    detector_type = "rule"

    def detect(
        self, dataset: LogDataset, features: pd.DataFrame | None = None
    ) -> list[Alert]:
        nw = dataset.network_logs
        if nw.empty:
            return []

        non_app = nw[~nw["dst_domain"].apply(is_approved_domain)].copy()
        if non_app.empty:
            return []
        non_app["date"] = non_app["timestamp"].dt.strftime("%Y-%m-%d")

        alerts: list[Alert] = []
        for (emp_id, date_str), grp in non_app.groupby(["employee_id", "date"]):
            total_mb = float(grp["bytes_out"].sum()) / (1024.0 * 1024.0)
            if total_mb <= EXFIL_NETWORK_MIN_MB:
                continue
            grp_sorted = grp.sort_values("timestamp")
            first_ts = grp_sorted["timestamp"].iloc[0]
            last_ts = grp_sorted["timestamp"].iloc[-1]
            domains = ", ".join(sorted(grp_sorted["dst_domain"].unique()[:3]))
            score = min(0.98, 0.82 + 0.16 * min(1.0, (total_mb - EXFIL_NETWORK_MIN_MB) / 1000.0))
            alerts.append(
                Alert(
                    detector=self.name,
                    detector_type=self.detector_type,
                    severity=_severity_from_score(score),
                    score=score,
                    employee_id=str(emp_id),
                    event_ids=grp_sorted["event_id"].astype(str).tolist(),
                    first_seen=first_ts.isoformat(),
                    last_seen=last_ts.isoformat(),
                    title=f"{total_mb:.0f} MB sent to non-approved domain ({domains})",
                    explanation=(
                        f"Employee {emp_id} transferred {total_mb:.1f} MB outbound to "
                        f"non-approved domain(s) ({domains}) on {date_str}."
                    ),
                )
            )
        return alerts


class SuspiciousLoginRule:
    """Detect 3+ failed logins followed by a successful login from a new location or IP."""

    name = "rule_suspicious_login"
    detector_type = "rule"

    def detect(
        self, dataset: LogDataset, features: pd.DataFrame | None = None
    ) -> list[Alert]:
        lg = dataset.logins
        if lg.empty:
            return []

        home_locs = compute_home_locations(lg)
        alerts: list[Alert] = []

        for emp_id, grp in lg.groupby("employee_id"):
            grp_sorted = grp.sort_values("timestamp").reset_index(drop=True)
            home_loc = home_locs.get(str(emp_id), "")

            # Baseline IPs: most common successful IP(s) or internal 10.x IPs seen in normal logins.
            succ_ips = grp_sorted[grp_sorted["success"]]["ip"].value_counts()
            primary_ip = str(succ_ips.index[0]) if not succ_ips.empty else ""

            window = timedelta(hours=SUSPICIOUS_LOGIN_WINDOW_HOURS)
            i = 0
            while i < len(grp_sorted):
                row = grp_sorted.iloc[i]
                if row["success"]:
                    is_new_loc = str(row["location"]) != home_loc and home_loc != ""
                    is_new_ip = str(row["ip"]) != primary_ip and primary_ip != ""
                    if is_new_loc or is_new_ip:
                        prior = grp_sorted.iloc[:i]
                        recent_fails = prior[
                            (~prior["success"])
                            & (prior["timestamp"] >= row["timestamp"] - window)
                        ]
                        if len(recent_fails) >= SUSPICIOUS_LOGIN_MIN_FAILURES:
                            ev_ids = (
                                recent_fails["event_id"].astype(str).tolist()
                                + [str(row["event_id"])]
                            )
                            first_ts = recent_fails["timestamp"].iloc[0]
                            last_ts = row["timestamp"]
                            score = 0.88 if is_new_loc else 0.78
                            alerts.append(
                                Alert(
                                    detector=self.name,
                                    detector_type=self.detector_type,
                                    severity=_severity_from_score(score),
                                    score=score,
                                    employee_id=str(emp_id),
                                    event_ids=ev_ids,
                                    first_seen=first_ts.isoformat(),
                                    last_seen=last_ts.isoformat(),
                                    title=(
                                        f"{len(recent_fails)} failed logins followed by login "
                                        f"from {row['location']} ({row['ip']})"
                                    ),
                                    explanation=(
                                        f"Employee {emp_id} had {len(recent_fails)} failed login "
                                        f"attempts followed by a successful login from {row['location']} "
                                        f"(IP {row['ip']})."
                                    ),
                                )
                            )
                i += 1
        return alerts


def get_rule_detectors() -> list[Detector]:
    """Return instances of all rule-based detectors."""
    return [
        AfterHoursDownloadRule(),
        ExternalConfidentialEmailRule(),
        UsbConfidentialCopyRule(),
        AfterHoursPrintRule(),
        ExfilNetworkRule(),
        SuspiciousLoginRule(),
    ]
