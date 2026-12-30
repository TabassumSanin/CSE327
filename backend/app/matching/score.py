"""Suggested matches: the SRS 4.2.4 scoring rules, without distance.

Rules, not an AI model. The SRS weights are distance 30, shelf life 30,
quantity 20, dietary 10 and priority 10. The platform has no map service or
food coordinates yet, so distance is left out and the other four weights are
scaled to 100. A pair below 50 is not suggested (BR-SRS-48). A suggestion
never reserves food (BR-SRS-24).
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import datetime
from typing import Any

WEIGHTS = {"shelf_life": 30, "quantity": 20, "dietary": 10, "priority": 10}
MIN_SCORE = 50
# BR-SRS-26: the margin before the safe time. Travel time is not known.
MARGIN_HOURS = 0.25
COMFORTABLE_HOURS = 4.0
PRIORITY = {"low": 0.25, "normal": 0.5, "high": 0.75, "urgent": 1.0}
# "No milk" in a demand excludes food that lists Milk.
AVOID_PREFIX = "No "


@dataclass(frozen=True)
class Match:
    listing_id: Any
    demand_id: Any
    score: int
    shelf_life: int
    quantity: int
    dietary: int
    priority: int
    ask_donor: list[str]


def score_pair(
    demand: Mapping[str, Any], listing: Mapping[str, Any], now: datetime
) -> Match | None:
    """The match, or None when the pair must not be suggested."""
    if demand["category"] != listing["category"]:
        return None
    available = float(listing["available_quantity"] or 0)
    needed = float(demand["quantity_needed"])
    if available <= 0 or needed <= 0 or listing["safe_until"] is None:
        return None
    hours = (listing["safe_until"] - now).total_seconds() / 3600
    if hours <= MARGIN_HOURS:
        return None

    avoid = [x for x in demand["dietary_needs"] if x.startswith(AVOID_PREFIX)]
    contains = {str(item).lower() for item in listing["allergens"] or []}
    if any(x.removeprefix(AVOID_PREFIX).lower() in contains for x in avoid):
        return None
    ask = [x for x in demand["dietary_needs"] if x not in avoid]

    shelf_life = min((hours - MARGIN_HOURS) / (COMFORTABLE_HOURS - MARGIN_HOURS), 1.0)
    same_unit = demand["quantity_unit"] == listing["quantity_unit"]
    # Units are never converted (BR-SRS-12), so different units cannot score.
    quantity = min(available, needed) / max(available, needed) if same_unit else 0.0
    dietary = 0.5 if ask else 1.0
    priority = PRIORITY[demand["urgency"]]

    points = (
        shelf_life * WEIGHTS["shelf_life"]
        + quantity * WEIGHTS["quantity"]
        + dietary * WEIGHTS["dietary"]
        + priority * WEIGHTS["priority"]
    )
    score = round(points / sum(WEIGHTS.values()) * 100)
    if score < MIN_SCORE:
        return None
    return Match(
        listing_id=listing["id"],
        demand_id=demand["id"],
        score=score,
        shelf_life=round(shelf_life * 100),
        quantity=round(quantity * 100),
        dietary=round(dietary * 100),
        priority=round(priority * 100),
        ask_donor=ask,
    )


def suggest(
    demands: Iterable[Mapping[str, Any]],
    listings: Iterable[Mapping[str, Any]],
    now: datetime,
) -> list[Match]:
    """Best demand for each listing, highest score first."""
    open_demands = [d for d in demands if d["status"] == "open"]
    best: list[Match] = []
    for listing in listings:
        pairs = [score_pair(demand, listing, now) for demand in open_demands]
        found = [pair for pair in pairs if pair is not None]
        if found:
            best.append(max(found, key=lambda match: match.score))
    return sorted(best, key=lambda match: (-match.score, str(match.listing_id)))
