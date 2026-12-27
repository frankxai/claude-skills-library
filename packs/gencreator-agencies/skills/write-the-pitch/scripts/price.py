#!/usr/bin/env python3
"""Work out a monthly price from hours, costs and the margin the agency wants.

  python3 price.py '{"currency":"EUR","hourly_cost":38,"margin":50,"costs":60,
                     "hours":{"planning":4,"filming":5,"editing":12,"calls":2,"changes":3}}'

price = cost / (1 - margin). Adding the margin on top of the cost gives a
different, lower price, which is the usual mistake.
"""
import json
import math
import sys


def number(data, key, default=None):
    value = data.get(key, default)
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or value < 0:
        raise ValueError(f'"{key}" must be a number of zero or more')
    return float(value)


def price(data):
    hours = data.get("hours")
    if not isinstance(hours, dict) or not hours:
        raise ValueError('"hours" must list at least one job, such as {"editing": 12}')
    total = sum(number(hours, k) for k in hours)
    hourly = number(data, "hourly_cost")
    costs = number(data, "costs", 0)
    margin = number(data, "margin")
    if margin >= 95:
        raise ValueError('"margin" is a percentage below 95, such as 50')
    cost = total * hourly + costs
    if cost <= 0:
        raise ValueError("the monthly cost comes to zero, so there is nothing to price")
    monthly = cost / (1 - margin / 100)
    step = 10 if monthly < 1000 else 50
    rounded = math.ceil(monthly / step - 1e-9) * step
    out = {
        "currency": data.get("currency", "EUR"),
        "hours": round(total, 2),
        "monthly_cost": round(cost, 2),
        "monthly_price": rounded,
        "margin_at_that_price": round(100 * (1 - cost / rounded), 1),
    }
    if "quoted" in data:
        quoted = number(data, "quoted")
        if quoted <= 0:
            raise ValueError('"quoted" must be more than zero')
        out["margin_at_quoted"] = round(100 * (1 - cost / quoted), 1)
        out["hours_the_quote_covers"] = max(0.0, round((quoted * (1 - margin / 100) - costs) / hourly, 1)) if hourly else None
    return out


if __name__ == "__main__":
    try:
        if len(sys.argv) != 2:
            raise ValueError("give one argument: the JSON, or a path to a .json file")
        raw = sys.argv[1]
        if not raw.lstrip().startswith("{"):
            with open(raw, encoding="utf-8") as handle:
                raw = handle.read()
        print(json.dumps(price(json.loads(raw)), indent=2))
    except (ValueError, OSError) as error:
        print(f"Can't work out a price: {error}", file=sys.stderr)
        sys.exit(1)
