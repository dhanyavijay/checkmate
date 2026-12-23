import pytest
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
