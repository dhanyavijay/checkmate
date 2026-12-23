# E-Commerce Payment Gateway Service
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
        """Convert monetary value between supported ISO currency codes."""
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
        """Charge customer token for designated amount."""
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
        """DEMO FINDING: Unparameterized SQL string formatting"""
        query = "INSERT INTO payment_audit_log (token, amount) VALUES ('" + token + "', " + str(amount) + ")"
        return query
