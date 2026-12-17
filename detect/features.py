"""Daily per-employee behavioral feature extraction."""

from __future__ import annotations

import pandas as pd

from detect.constants import is_approved_domain, is_company_email
from detect.loader import LogDataset

FEATURE_COLUMNS: list[str] = [
    "confidential_downloads",
    "total_downloads",
    "after_hours_events",
    "external_emails",
    "external_attachment_kb",
    "usb_mb_copied",
    "unregistered_usb_use",
    "confidential_pages_printed",
    "non_approved_network_mb",
    "failed_logins",
    "new_or_foreign_logins",
]

FEATURE_LABELS: dict[str, str] = {
    "confidential_downloads": "confidential file downloads",
    "total_downloads": "total file downloads",
    "after_hours_events": "after-hours activity events",
    "external_emails": "outbound external emails",
    "external_attachment_kb": "external email attachment volume (KB)",
    "usb_mb_copied": "USB data copied (MB)",
    "unregistered_usb_use": "unregistered USB events",
    "confidential_pages_printed": "confidential pages printed",
    "non_approved_network_mb": "network egress to non-approved domains (MB)",
    "failed_logins": "failed login attempts",
    "new_or_foreign_logins": "logins from new or foreign locations",
}


def _add_date_col(df: pd.DataFrame) -> pd.DataFrame:
    if df.empty:
        return df
    out = df.copy()
    out["date"] = out["timestamp"].dt.strftime("%Y-%m-%d")
    out["hour"] = out["timestamp"].dt.hour
    return out


def compute_home_locations(logins: pd.DataFrame) -> dict[str, str]:
    """Infer each employee's primary/home login location (most frequent location)."""
    if logins.empty:
        return {}
    # Prefer successful logins when determining home location; fall back to all logins.
    succ = logins[logins["success"]]
    source = succ if not succ.empty else logins
    counts = source.groupby(["employee_id", "location"]).size().reset_index(name="cnt")
    counts = counts.sort_values(["employee_id", "cnt"], ascending=[True, False])
    top = counts.drop_duplicates(subset=["employee_id"], keep="first")
    return dict(zip(top["employee_id"], top["location"]))


def build_daily_features(dataset: LogDataset) -> pd.DataFrame:
    """Build one feature row per (employee_id, date) across all log sources."""
    fa = _add_date_col(dataset.file_access)
    em = _add_date_col(dataset.emails)
    usb = _add_date_col(dataset.usb_events)
    pr = _add_date_col(dataset.print_logs)
    lg = _add_date_col(dataset.logins)
    nw = _add_date_col(dataset.network_logs)

    # Collect all observed (employee_id, date) pairs.
    pairs: list[pd.DataFrame] = []
    for df in (fa, em, usb, pr, lg, nw):
        if not df.empty:
            pairs.append(df[["employee_id", "date"]].drop_duplicates())

    if not pairs:
        return pd.DataFrame(columns=["employee_id", "date", *FEATURE_COLUMNS])

    base = (
        pd.concat(pairs, ignore_index=True)
        .drop_duplicates()
        .sort_values(["employee_id", "date"])
        .reset_index(drop=True)
    )

    for col in FEATURE_COLUMNS:
        base[col] = 0.0

    def _merge_agg(agg_df: pd.DataFrame, col_name: str) -> None:
        nonlocal base
        if agg_df.empty:
            return
        merged = base.merge(agg_df, on=["employee_id", "date"], how="left")
        base[col_name] = merged[col_name + "_new"].fillna(base[col_name])

    # 1 & 2. File access: confidential downloads and total downloads
    if not fa.empty:
        dl = fa[fa["action"] == "download"]
        if not dl.empty:
            tot_dl = (
                dl.groupby(["employee_id", "date"]).size().reset_index(name="total_downloads_new")
            )
            _merge_agg(tot_dl, "total_downloads")

            conf_dl = dl[dl["sensitivity"] == "confidential"]
            if not conf_dl.empty:
                c_dl = (
                    conf_dl.groupby(["employee_id", "date"])
                    .size()
                    .reset_index(name="confidential_downloads_new")
                )
                _merge_agg(c_dl, "confidential_downloads")

    # 3. After-hours events across all 6 log sources (hour < 8 or hour >= 20)
    ah_frames: list[pd.DataFrame] = []
    for df in (fa, em, usb, pr, lg, nw):
        if not df.empty:
            ah = df[(df["hour"] < 8) | (df["hour"] >= 20)]
            if not ah.empty:
                ah_frames.append(ah[["employee_id", "date"]])
    if ah_frames:
        ah_all = pd.concat(ah_frames, ignore_index=True)
        ah_cnt = (
            ah_all.groupby(["employee_id", "date"]).size().reset_index(name="after_hours_events_new")
        )
        _merge_agg(ah_cnt, "after_hours_events")

    # 4 & 5. External emails and external attachment KB
    if not em.empty:
        ext = em[
            (em["direction"] == "outbound") & (~em["to_address"].apply(is_company_email))
        ]
        if not ext.empty:
            ext_cnt = (
                ext.groupby(["employee_id", "date"]).size().reset_index(name="external_emails_new")
            )
            _merge_agg(ext_cnt, "external_emails")

            ext_kb = (
                ext.groupby(["employee_id", "date"])["attachment_size_kb"]
                .sum()
                .reset_index(name="external_attachment_kb_new")
            )
            _merge_agg(ext_kb, "external_attachment_kb")

    # 6 & 7. USB MB copied and unregistered USB use
    if not usb.empty:
        usb_copy = usb[usb["action"] == "copy"]
        if not usb_copy.empty:
            usb_mb = (
                usb_copy.groupby(["employee_id", "date"])["size_mb"]
                .sum()
                .reset_index(name="usb_mb_copied_new")
            )
            _merge_agg(usb_mb, "usb_mb_copied")

        unreg = usb[~usb["registered"]]
        if not unreg.empty:
            unreg_cnt = (
                unreg.groupby(["employee_id", "date"])
                .size()
                .reset_index(name="unregistered_usb_use_new")
            )
            _merge_agg(unreg_cnt, "unregistered_usb_use")

    # 8. Confidential pages printed
    if not pr.empty:
        conf_pr = pr[pr["sensitivity"] == "confidential"]
        if not conf_pr.empty:
            pr_pages = (
                conf_pr.groupby(["employee_id", "date"])["pages"]
                .sum()
                .reset_index(name="confidential_pages_printed_new")
            )
            _merge_agg(pr_pages, "confidential_pages_printed")

    # 9. Bytes out in MB to non-approved domains
    if not nw.empty:
        non_app = nw[~nw["dst_domain"].apply(is_approved_domain)]
        if not non_app.empty:
            nw_mb = (
                non_app.groupby(["employee_id", "date"])["bytes_out"]
                .sum()
                .div(1024.0 * 1024.0)
                .reset_index(name="non_approved_network_mb_new")
            )
            _merge_agg(nw_mb, "non_approved_network_mb")

    # 10 & 11. Failed logins and logins from new/foreign locations
    if not lg.empty:
        failed = lg[~lg["success"]]
        if not failed.empty:
            f_cnt = (
                failed.groupby(["employee_id", "date"]).size().reset_index(name="failed_logins_new")
            )
            _merge_agg(f_cnt, "failed_logins")

        home_locs = compute_home_locations(lg)
        lg_foreign = lg[lg.apply(lambda r: r["location"] != home_locs.get(r["employee_id"], r["location"]), axis=1)]
        if not lg_foreign.empty:
            for_cnt = (
                lg_foreign.groupby(["employee_id", "date"])
                .size()
                .reset_index(name="new_or_foreign_logins_new")
            )
            _merge_agg(for_cnt, "new_or_foreign_logins")

    return base


def get_day_event_index(
    dataset: LogDataset,
) -> dict[tuple[str, str], tuple[list[str], str, str]]:
    """Map (employee_id, date) -> (event_ids, first_seen_iso, last_seen_iso)."""
    frames: list[pd.DataFrame] = []
    for df in (
        dataset.file_access,
        dataset.emails,
        dataset.usb_events,
        dataset.print_logs,
        dataset.logins,
        dataset.network_logs,
    ):
        if not df.empty:
            sub = df[["employee_id", "event_id", "timestamp"]].copy()
            sub["date"] = sub["timestamp"].dt.strftime("%Y-%m-%d")
            frames.append(sub)

    if not frames:
        return {}

    combined = pd.concat(frames, ignore_index=True).sort_values("timestamp")
    index: dict[tuple[str, str], tuple[list[str], str, str]] = {}
    for (emp_id, date_str), grp in combined.groupby(["employee_id", "date"]):
        event_ids = grp["event_id"].astype(str).tolist()
        first_seen = grp["timestamp"].iloc[0].isoformat()
        last_seen = grp["timestamp"].iloc[-1].isoformat()
        index[(str(emp_id), str(date_str))] = (event_ids, first_seen, last_seen)
    return index
