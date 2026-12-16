#!/usr/bin/env python3
"""Build a public, normalized FinLab daily snapshot for mapped stocks.

FinLab authentication is supplied only through the runner environment. This
script never prints credentials and writes only the selected market fields.
"""

from __future__ import annotations

import json
import math
import os
import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo


ROOT = Path(__file__).resolve().parents[1]
MAPPING_PATH = ROOT / "public" / "mapping.json"
OUTPUT_PATH = ROOT / "public" / "finlab-snapshot.json"
DATASETS = {
    "close": "price:收盤價",
    "turnover": "price:成交金額",
    "foreign_net_shares": (
        "institutional_investors_trading_summary:"
        "外陸資買賣超股數(不含外資自營商)"
    ),
    "trust_net_shares": "institutional_investors_trading_summary:投信買賣超股數",
}


def fail(message: str) -> int:
    print(message, file=sys.stderr)
    return 1


def finite_number(value):
    if value is None:
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def safe_error_category(exc: Exception) -> str:
    """Classify FinLab failures without printing request details or credentials."""
    message = str(exc).lower()
    if any(term in message for term in ("401", "403", "unauthorized", "token expired", "login failed")):
        return "authentication"
    if "quota" in message or "limit exceeded" in message:
        return "quota"
    if any(term in message for term in ("timeout", "connection", "network", "name resolution")):
        return "network"
    if "download fail" in message or "empty dataframe" in message:
        return "dataset unavailable"
    return "request failed"


def date_key(value) -> str:
    return value.strftime("%Y%m%d") if hasattr(value, "strftime") else str(value)[:10].replace("-", "")


def main() -> int:
    required = ("FINLAB_REFRESH_TOKEN", "FINLAB_SESSION_ID", "FINLAB_API_KEY")
    if os.environ.get("GITHUB_ACTIONS") == "true":
        missing = [key for key in required if not os.environ.get(key)]
        if missing:
            return fail("Missing required FinLab authentication environment variables: " + ", ".join(missing))

    if not MAPPING_PATH.exists():
        return fail("public/mapping.json is missing.")
    mapping = json.loads(MAPPING_PATH.read_text(encoding="utf-8"))
    codes = sorted(
        {
            str(code).strip()
            for members in mapping.values()
            for code in members
            if str(code).strip().isdigit()
        }
    )
    if not codes:
        return fail("No numeric stock codes were found in public/mapping.json.")

    try:
        from finlab import data
    except ImportError:
        return fail("FinLab is not installed. Install finlab>=2.2.15 before running this script.")

    today = datetime.now(ZoneInfo("Asia/Taipei")).date()
    start = today - timedelta(days=14)
    frames = {}
    for field, dataset in DATASETS.items():
        try:
            frames[field] = data.get(
                dataset,
                start=start.isoformat(),
                end=today.isoformat(),
                lazy=False,
            )
        except Exception as exc:
            # Never print the exception text: some client errors include request context.
            category = safe_error_category(exc)
            return fail(f"FinLab download failed for {field} ({category}); no snapshot was written.")

    date_sets = [set(date_key(index) for index in frame.index) for frame in frames.values()]
    common_dates = set.intersection(*date_sets) if date_sets else set()
    if not common_dates:
        return fail("FinLab datasets have no common published trading date; no snapshot was written.")
    latest = max(common_dates)
    latest_date = date(int(latest[:4]), int(latest[4:6]), int(latest[6:8]))
    if (today - latest_date).days > 7:
        return fail(f"Latest common FinLab data is stale ({latest}); no snapshot was written.")

    selected = {}
    for field, frame in frames.items():
        row = None
        for index in frame.index:
            if date_key(index) == latest:
                row = frame.loc[index]
                break
        if row is None:
            return fail(f"FinLab dataset {DATASETS[field]} is missing the common date; no snapshot was written.")
        selected[field] = row

    stocks = {}
    for code in codes:
        item = {field: finite_number(row.get(code)) for field, row in selected.items()}
        stocks[code] = item

    quoted = sum(1 for item in stocks.values() if item["close"] is not None and item["turnover"] is not None)
    chipped = sum(
        1
        for item in stocks.values()
        if item["foreign_net_shares"] is not None or item["trust_net_shares"] is not None
    )
    quote_coverage = quoted / len(codes)
    chip_coverage = chipped / len(codes)
    if quote_coverage < 0.70 or chip_coverage < 0.70:
        return fail(
            "FinLab snapshot coverage is too low "
            f"(quotes {quote_coverage:.1%}, chips {chip_coverage:.1%}); no snapshot was written."
        )

    snapshot = {
        "version": 1,
        "date": latest,
        "generatedAt": datetime.now(ZoneInfo("Asia/Taipei")).isoformat(),
        "source": "FinLab",
        "attribution": "財經資料來源：FinLab",
        "units": {
            "close": "TWD/share",
            "turnover": "TWD",
            "foreign_net_shares": "shares",
            "trust_net_shares": "shares",
        },
        "datasets": DATASETS,
        "coverage": {
            "mappedStocks": len(codes),
            "quotes": quoted,
            "chips": chipped,
        },
        "stocks": stocks,
    }

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    temporary = OUTPUT_PATH.with_suffix(".json.tmp")
    temporary.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    temporary.replace(OUTPUT_PATH)
    print(
        f"Saved FinLab snapshot: date={latest}, quotes={quoted}/{len(codes)}, "
        f"chips={chipped}/{len(codes)}."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
