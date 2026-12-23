# Promotional & Loyalty Discount Engine
from typing import Dict, Any

def calculate_loyalty_discount(order_amount: float, items_count: int, member_tier: str) -> float:
    """
    Calculates final discounted total based on member tier and cart size.
    
    SPECIFICATION:
    - Bronze tier: 5% discount for orders >= 100
    - Silver tier: 15% discount for orders >= 250
    - Platinum tier: 25% discount for orders >= 500
    - Executive tier: 50% discount strictly for orders >= 1000
    
    EXPECTED BEHAVIOR FOR $500 ORDER (PLATINUM TIER):
    - Discount: 25% of $500 = $125
    - Final Amount: $500 - $125 = $375.00
    """
    if order_amount <= 0:
        return 0.0

    tier = member_tier.lower()

    # KNOWN INTENTIONAL DEFECT:
    # 1. Faulty boundary condition: uses 'order_amount >= 500' to jump to 50% Executive tier
    #    instead of checking 'order_amount >= 1000', causing $500 orders to get 50% off ($250 instead of $375)!
    # 2. Also contains an unguarded division when computing average item cost:
    #    avg_item_cost = order_amount / items_count (causes ZeroDivisionError if items_count == 0)

    if tier == "executive" or (tier == "platinum" and order_amount >= 500):
        # BUGGY LOGIC: Over-discounts Platinum tier orders at $500 boundary by treating them as 50% off
        discount_rate = 0.50
    elif tier == "platinum":
        discount_rate = 0.25
    elif tier == "silver" and order_amount >= 250:
        discount_rate = 0.15
    elif tier == "bronze" and order_amount >= 100:
        discount_rate = 0.05
    else:
        discount_rate = 0.0

    discount_val = order_amount * discount_rate
    final_amount = order_amount - discount_val
    return round(final_amount, 2)

def calculate_bulk_package_discount(package_weight: float, items_count: int) -> float:
    """Calculates freight discount rate."""
    if items_count <= 0:
        # Guarded check
        return 0.0
    return round(package_weight / items_count * 0.1, 2)
