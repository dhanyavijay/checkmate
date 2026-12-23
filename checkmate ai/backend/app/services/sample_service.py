import os
import json
from sqlalchemy.orm import Session
from app.models.project import Project, ProjectSourceFile
from app.models.test_case import TestCase
from app.models.api_testing import APISpecification, APITestCase
from app.models.quality import QualityGate
from app.models.activity import ActivityEvent

SAMPLE_GATEWAY_PY = """# E-Commerce Payment Gateway Service
import os
from typing import Dict, Any, Optional

# Supported exchange rates against base currency USD
EXCHANGE_RATES = {
    "USD": 1.0,
    "EUR": 0.92,
    "GBP": 0.79,
    "JPY": 155.0,
    "CAD": 1.36
}

# DEMO FINDING: Insecure hardcoded testing secret
PAYMENT_GATEWAY_SECRET = "sk_live_9921_checkmate_prod_insecure"

class PaymentGateway:
    def __init__(self, merchant_id: str = "merch_cm_01"):
        self.merchant_id = merchant_id
        self.processed_transactions = []

    def convert_currency(self, amount: float, from_curr: str, to_curr: str) -> float:
        \"\"\"Convert monetary value between supported ISO currency codes.\"\"\"
        if amount < 0:
            raise ValueError("Amount cannot be negative.")
        
        from_code = from_curr.upper()
        to_code = to_curr.upper()

        if from_code not in EXCHANGE_RATES or to_code not in EXCHANGE_RATES:
            raise ValueError(f"Unsupported currency conversion: {from_curr} to {to_curr}")

        amount_in_usd = amount / EXCHANGE_RATES[from_code]
        converted = amount_in_usd * EXCHANGE_RATES[to_code]
        return round(converted, 2)

    def process_charge(self, amount: float, currency: str, token: str) -> Dict[str, Any]:
        \"\"\"Charge customer token for designated amount.\"\"\"
        if not token or not token.startswith("tok_"):
            return {"success": False, "error": "Invalid payment token"}
        if amount <= 0:
            return {"success": False, "error": "Amount must be strictly positive"}

        tx_id = f"tx_{len(self.processed_transactions) + 1001}"
        record = {
            "transaction_id": tx_id,
            "amount": amount,
            "currency": currency.upper(),
            "status": "settled"
        }
        self.processed_transactions.append(record)
        return {"success": True, "transaction": record}

    def log_audit_trail(self, token: str, amount: float):
        \"\"\"DEMO FINDING: Unparameterized SQL string formatting\"\"\"
        query = "INSERT INTO payment_audit_log (token, amount) VALUES ('" + token + "', " + str(amount) + ")"
        return query
"""

SAMPLE_DISCOUNTS_PY = """# Promotional & Loyalty Discount Engine
from typing import Dict, Any

def calculate_loyalty_discount(order_amount: float, items_count: int, member_tier: str) -> float:
    \"\"\"
    Calculates final discounted total based on member tier and cart size.
    
    SPECIFICATION:
    - Bronze tier: 5% discount for orders >= 100
    - Silver tier: 15% discount for orders >= 250
    - Platinum tier: 25% discount for orders >= 500
    - Executive tier: 50% discount strictly for orders >= 1000
    
    EXPECTED BEHAVIOR FOR $500 ORDER (PLATINUM TIER):
    - Discount: 25% of $500 = $125
    - Final Amount: $500 - $125 = $375.00
    \"\"\"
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
    \"\"\"Calculates freight discount rate.\"\"\"
    if items_count <= 0:
        # Guarded check
        return 0.0
    return round(package_weight / items_count * 0.1, 2)
"""

SAMPLE_FIXED_DISCOUNTS_PY = """# Promotional & Loyalty Discount Engine (VERIFIED FIX)
from typing import Dict, Any

def calculate_loyalty_discount(order_amount: float, items_count: int, member_tier: str) -> float:
    \"\"\"
    Calculates final discounted total based on member tier and cart size.
    
    SPECIFICATION:
    - Bronze tier: 5% discount for orders >= 100
    - Silver tier: 15% discount for orders >= 250
    - Platinum tier: 25% discount for orders >= 500
    - Executive tier: 50% discount strictly for orders >= 1000
    \"\"\"
    if order_amount <= 0:
        return 0.0

    tier = member_tier.lower()

    # CORRECTED LOGIC:
    if tier == "executive" and order_amount >= 1000:
        discount_rate = 0.50
    elif tier == "platinum" and order_amount >= 500:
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
    \"\"\"Calculates freight discount rate.\"\"\"
    if items_count <= 0:
        return 0.0
    return round(package_weight / items_count * 0.1, 2)
"""

SAMPLE_TEST_GATEWAY_PY = """import pytest
from ecommerce_payment.gateway import PaymentGateway

def test_valid_usd_charge():
    gateway = PaymentGateway()
    res = gateway.process_charge(100.0, "USD", "tok_visa_valid")
    assert res["success"] is True
    assert res["transaction"]["amount"] == 100.0
    assert res["transaction"]["status"] == "settled"

def test_currency_conversion_usd_to_eur():
    gateway = PaymentGateway()
    eur_amount = gateway.convert_currency(100.0, "USD", "EUR")
    assert eur_amount == 92.0

def test_invalid_token_rejected():
    gateway = PaymentGateway()
    res = gateway.process_charge(50.0, "USD", "invalid_token_raw")
    assert res["success"] is False
    assert "Invalid payment token" in res["error"]
"""

SAMPLE_TEST_DISCOUNTS_PY = """import pytest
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
    \"\"\"
    CRITICAL TEST TARGETING DOCUMENTED DEFECT:
    For an order of $500.00 with Platinum tier, specification stipulates 25% discount ($125 off).
    Expected total is $375.00.
    The buggy implementation improperly gives 50% off ($250.00 total) and will fail this assertion!
    \"\"\"
    order_amount = 500.0
    items_count = 4
    tier = "platinum"
    
    actual_final = calculate_loyalty_discount(order_amount, items_count, tier)
    expected_final = 375.0
    
    assert actual_final == expected_final, f"Expected final total ${expected_final}, but got ${actual_final} due to boundary error."
"""

SAMPLE_OPENAPI_JSON = {
    "openapi": "3.0.0",
    "info": {
        "title": "Payment & Discount Processing API",
        "description": "Checkmate AI Sample Microservice API Specification",
        "version": "1.0.0"
    },
    "servers": [
        {"url": "http://127.0.0.1:8000/api/v1/mock-service", "description": "Local Mock Service"}
    ],
    "paths": {
        "/payments/charge": {
            "post": {
                "summary": "Process Payment Charge",
                "operationId": "processCharge",
                "requestBody": {
                    "required": True,
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "required": ["amount", "currency", "token"],
                                "properties": {
                                    "amount": {"type": "number", "example": 100.0},
                                    "currency": {"type": "string", "example": "USD"},
                                    "token": {"type": "string", "example": "tok_visa_valid"}
                                }
                            }
                        }
                    }
                },
                "responses": {
                    "200": {
                        "description": "Payment successfully settled",
                        "content": {
                            "application/json": {
                                "schema": {
                                    "type": "object",
                                    "properties": {
                                        "success": {"type": "boolean"},
                                        "transaction_id": {"type": "string"}
                                    }
                                }
                            }
                        }
                    },
                    "400": {"description": "Invalid charge parameters or token"}
                }
            }
        },
        "/discounts/calculate": {
            "post": {
                "summary": "Calculate Loyalty Discount",
                "operationId": "calculateDiscount",
                "requestBody": {
                    "required": True,
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "required": ["order_amount", "member_tier"],
                                "properties": {
                                    "order_amount": {"type": "number", "example": 500.0},
                                    "items_count": {"type": "integer", "example": 4},
                                    "member_tier": {"type": "string", "example": "platinum"}
                                }
                            }
                        }
                    }
                },
                "responses": {
                    "200": {
                        "description": "Discount calculated successfully",
                        "content": {
                            "application/json": {
                                "schema": {
                                    "type": "object",
                                    "properties": {
                                        "final_amount": {"type": "number"},
                                        "discount_applied": {"type": "number"}
                                    }
                                }
                            }
                        }
                    }
                }
            }
        },
        "/rates/convert": {
            "get": {
                "summary": "Convert Currency",
                "operationId": "convertCurrency",
                "parameters": [
                    {"name": "amount", "in": "query", "required": True, "schema": {"type": "number"}},
                    {"name": "from", "in": "query", "required": True, "schema": {"type": "string"}},
                    {"name": "to", "in": "query", "required": True, "schema": {"type": "string"}}
                ],
                "responses": {
                    "200": {
                        "description": "Currency converted",
                        "content": {
                            "application/json": {
                                "schema": {
                                    "type": "object",
                                    "properties": {
                                        "converted_amount": {"type": "number"}
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

def seed_sample_project(db: Session, sample_dir_path: str = "sample-projects/ecommerce-payment") -> Project:
    """
    Seeds the realistic demonstration project into PostgreSQL and filesystem.
    """
    existing = db.query(Project).filter(Project.slug == "ecommerce-payment-demo").first()
    if existing:
        return existing

    # Create project record
    project = Project(
        name="Payment & Discount Microservice",
        slug="ecommerce-payment-demo",
        description="Core e-commerce checkout and loyalty discount engine with deliberate boundary condition defect for verification testing.",
        language="python",
        framework="pytest",
        repository_type="sample",
        is_demo=True,
        status="ready",
        source_root=sample_dir_path,
        total_files=4,
        total_lines=185
    )
    db.add(project)
    db.flush()

    # Create filesystem directory
    os.makedirs(os.path.join(sample_dir_path, "ecommerce_payment"), exist_ok=True)
    os.makedirs(os.path.join(sample_dir_path, "tests"), exist_ok=True)

    file_mapping = {
        "ecommerce_payment/__init__.py": "# Package init\n",
        "ecommerce_payment/gateway.py": SAMPLE_GATEWAY_PY,
        "ecommerce_payment/discounts.py": SAMPLE_DISCOUNTS_PY,
        "tests/__init__.py": "# Tests init\n",
        "tests/test_gateway.py": SAMPLE_TEST_GATEWAY_PY,
        "tests/test_discounts.py": SAMPLE_TEST_DISCOUNTS_PY,
    }

    for rel_path, content in file_mapping.items():
        disk_path = os.path.join(sample_dir_path, rel_path)
        with open(disk_path, "w", encoding="utf-8") as f:
            f.write(content)

        source_file = ProjectSourceFile(
            project_id=project.id,
            file_path=rel_path,
            file_name=os.path.basename(rel_path),
            extension="py",
            content=content,
            line_count=len(content.splitlines()),
            file_size_bytes=len(content.encode("utf-8")),
            is_test_file="test" in rel_path
        )
        db.add(source_file)

    # Save OpenAPI spec to disk and db
    spec_path = os.path.join(sample_dir_path, "openapi.json")
    with open(spec_path, "w", encoding="utf-8") as f:
        json.dump(SAMPLE_OPENAPI_JSON, f, indent=2)

    api_spec = APISpecification(
        project_id=project.id,
        title="Payment & Discount Processing API",
        version="1.0.0",
        spec_type="openapi3",
        raw_content=json.dumps(SAMPLE_OPENAPI_JSON, indent=2),
        base_url="http://127.0.0.1:8000/api/v1/mock-service",
        endpoints_count=3
    )
    db.add(api_spec)
    db.flush()

    # Generate API Test Cases for the spec
    from app.services.api_testing_service import api_testing_service
    api_testing_service.generate_test_cases_from_spec(db, api_spec, SAMPLE_OPENAPI_JSON)

    # Pre-configure Default Quality Gate
    gate = QualityGate(
        project_id=project.id,
        name="Strict Production Release Gate",
        description="Requires 100% test pass rate, >= 80% measured coverage, >= 70% mutation score, and zero critical vulnerabilities.",
        is_active=True,
        min_pass_rate=100.0,
        min_coverage=80.0,
        min_mutation_score=70.0,
        max_critical_findings=0,
        max_high_findings=0,
        last_evaluation_status="not_evaluated"
    )
    db.add(gate)

    # Pre-register Test Cases
    tc1 = TestCase(
        project_id=project.id,
        title="test_valid_usd_charge",
        description="Verify successful payment charge with standard token and USD currency",
        test_type="unit",
        target_file="ecommerce_payment/gateway.py",
        target_symbol="process_charge",
        test_code=SAMPLE_TEST_GATEWAY_PY,
        review_status="accepted",
        last_execution_status="untested"
    )
    tc2 = TestCase(
        project_id=project.id,
        title="test_platinum_tier_threshold_discount",
        description="Verify exact $500 threshold discount for Platinum member tier (Detects boundary flaw)",
        test_type="boundary",
        target_file="ecommerce_payment/discounts.py",
        target_symbol="calculate_loyalty_discount",
        test_code=SAMPLE_TEST_DISCOUNTS_PY,
        review_status="accepted",
        last_execution_status="untested"
    )
    db.add(tc1)
    db.add(tc2)

    # Add Activity event
    event = ActivityEvent(
        project_id=project.id,
        event_type="project_created",
        title="Sample Project Seeded",
        description="Seeded Payment & Discount Microservice demo project with deliberate boundary condition defect."
    )
    db.add(event)

    db.commit()
    db.refresh(project)
    return project
