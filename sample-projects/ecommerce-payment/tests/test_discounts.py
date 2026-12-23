import pytest
from ecommerce_payment.discounts import calculate_loyalty_discount

def test_standard_bronze_discount():
    # 5% of 100 = 5 -> 95.0
    total = calculate_loyalty_discount(100.0, 2, "bronze")
    assert total == 95.0

def test_silver_tier_discount():
    # 15% of 300 = 45 -> 255.0
    total = calculate_loyalty_discount(300.0, 3, "silver")
    assert total == 255.0

def test_platinum_tier_threshold_discount():
    """
    CRITICAL TEST TARGETING DOCUMENTED DEFECT:
    For an order of $500.00 with Platinum tier, specification stipulates 25% discount ($125 off).
    Expected total is $375.00.
    The buggy implementation improperly gives 50% off ($250.00 total) and will fail this assertion!
    """
    order_amount = 500.0
    items_count = 4
    tier = "platinum"
    
    actual_final = calculate_loyalty_discount(order_amount, items_count, tier)
    expected_final = 375.0
    
    assert actual_final == expected_final, f"Expected final total ${expected_final}, but got ${actual_final} due to boundary error."
