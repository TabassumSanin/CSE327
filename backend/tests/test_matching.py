"""The SRS 4.2.4 scoring rules, without distance."""

from datetime import UTC, datetime, timedelta

import pytest

from app.matching.score import score_pair, suggest

NOW = datetime(2026, 12, 19, 6, 0, tzinfo=UTC)
DEMAND = {
    "id": "d1",
    "status": "open",
    "category": "bakery",
    "quantity_needed": 10,
    "quantity_unit": "packs",
    "urgency": "urgent",
    "dietary_needs": [],
}
FOOD = {
    "id": "f1",
    "category": "bakery",
    "available_quantity": 10,
    "quantity_unit": "packs",
    "allergens": ["None"],
    "safe_until": NOW + timedelta(hours=8),
}


def score(demand=None, food=None):
    return score_pair({**DEMAND, **(demand or {})}, {**FOOD, **(food or {})}, NOW)


def test_a_perfect_pair_scores_100():
    assert score().score == 100


@pytest.mark.parametrize(
    ("demand", "food", "expected"),
    [
        ({"urgency": "low"}, {}, 89),  # priority 0.25: 62.5 of 70
        ({}, {"available_quantity": 5}, 86),  # half the quantity: 60 of 70
        ({}, {"quantity_unit": "kg"}, 71),  # units are never converted: 50 of 70
        ({"dietary_needs": ["Halal"]}, {}, 93),  # the donor must be asked: 65 of 70
        ({"dietary_needs": ["No Milk"]}, {}, 100),
    ],
)
def test_each_rule_changes_the_score(demand, food, expected):
    assert score(demand, food).score == expected


@pytest.mark.parametrize(
    ("demand", "food"),
    [
        ({}, {"category": "packaged"}),
        ({}, {"available_quantity": 0}),
        ({}, {"safe_until": NOW + timedelta(minutes=15)}),
        ({}, {"safe_until": None}),
        ({"dietary_needs": ["No Milk"]}, {"allergens": ["Milk", "Gluten"]}),
        # 25 of 70 points is below 50%.
        (
            {"urgency": "low"},
            {"quantity_unit": "kg", "safe_until": NOW + timedelta(hours=1)},
        ),
    ],
)
def test_pairs_that_are_never_suggested(demand, food):
    assert score(demand, food) is None


def test_best_open_demand_for_each_food_highest_first():
    demands = [
        DEMAND,
        {**DEMAND, "id": "d2", "urgency": "low"},
        {**DEMAND, "id": "d3", "status": "closed"},
    ]
    foods = [{**FOOD, "id": "f2", "available_quantity": 5}, FOOD]
    result = suggest(demands, foods, NOW)
    assert [(m.listing_id, m.demand_id) for m in result] == [("f1", "d1"), ("f2", "d1")]
