#!/usr/bin/env python3
"""Read-only probe for FinLab's published Taiwan one-minute bars.

This inspects after-market historical data. It does not provide live quotes,
write project data, or change the production Worker.
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import date


def iso(value):
    if value is None:
        return None
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return str(value)


def serializable(value):
    if value is None:
        return None
    item = getattr(value, "item", None)
    if callable(item):
        value = item()
    if isinstance(value, float):
        import math

        return value if math.isfinite(value) else None
    return value


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--codes", nargs="+", required=True, help="Taiwan stock codes, e.g. 2330 6488")
    parser.add_argument("--date", required=True, help="Taipei trading date in YYYY-MM-DD format")
    args = parser.parse_args()

    try:
        trade_date = date.fromisoformat(args.date)
    except ValueError:
        parser.error("--date must use YYYY-MM-DD")

    codes = [str(code).strip() for code in args.codes]
    invalid = [code for code in codes if not code.isdigit()]
    if invalid:
        parser.error("stock codes must contain digits only: " + ", ".join(invalid))

    try:
        from finlab import data
    except ImportError:
        print(
            "FinLab's Python client is not installed. Run this in your existing FinLab environment.",
            file=sys.stderr,
        )
        return 2

    results = []
    failures = 0
    for code in codes:
        dataset = f"tw_minute:{code}"
        try:
            bars = data.get(dataset, start=trade_date.isoformat(), end=trade_date.isoformat())
            columns = [str(column) for column in bars.columns]
            if bars.empty:
                results.append({"code": code, "dataset": dataset, "status": "empty", "columns": columns})
                failures += 1
                continue

            latest = bars.iloc[-1]
            timestamp = latest.get("timestamp")
            result = {
                "code": code,
                "dataset": dataset,
                "status": "ok",
                "rows": int(len(bars)),
                "trade_date": iso(latest.get("trade_date")),
                "last_timestamp": iso(timestamp),
                "session": serializable(latest.get("session")),
                "open": serializable(latest.get("open")),
                "high": serializable(latest.get("high")),
                "low": serializable(latest.get("low")),
                "close": serializable(latest.get("close")),
                "volume": serializable(latest.get("volume")),
                "volume_unit": bars.attrs.get("volume_unit"),
                "is_live_quote": False,
                "columns": columns,
            }
            results.append(result)
        except Exception as exc:  # Report the error class only; never print auth details.
            results.append(
                {
                    "code": code,
                    "dataset": dataset,
                    "status": "error",
                    "error_type": type(exc).__name__,
                    "detail": "See the FinLab client output locally; exception text is omitted to protect credentials.",
                }
            )
            failures += 1

    report = {
        "source": "FinLab tw_minute (after-market one-minute bars)",
        "requested_date": trade_date.isoformat(),
        "requested_codes": codes,
        "is_live_quote_source": False,
        "results": results,
    }
    print(json.dumps(report, ensure_ascii=False, indent=2, default=str))
    return 1 if failures == len(codes) else 0


if __name__ == "__main__":
    raise SystemExit(main())
