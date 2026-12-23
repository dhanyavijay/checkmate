from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field
from typing import Optional, Dict, Any

router = APIRouter(prefix="/mock-service", tags=["Mock Service for API Testing"])

class ChargeRequest(BaseModel):
    amount: float = Field(..., gt=0, description="Transaction amount")
    currency: str = Field(..., description="3-letter currency code")
    token: str = Field(..., description="Payment card token")

class DiscountRequest(BaseModel):
    order_amount: float = Field(..., gt=0)
    items_count: int = Field(default=1)
    member_tier: str = Field(default="bronze")

@router.post("/payments/charge")
async def mock_charge(req: ChargeRequest):
    if not req.token.startswith("tok_"):
        raise HTTPException(status_code=400, detail="Invalid payment token format. Expected prefix 'tok_'.")
    return {
        "success": True,
        "transaction_id": f"tx_mock_{int(req.amount * 100)}",
        "amount": req.amount,
        "currency": req.currency.upper(),
        "status": "settled"
    }

@router.post("/discounts/calculate")
async def mock_discount(req: DiscountRequest):
    tier = req.member_tier.lower()
    if tier == "executive" and req.order_amount >= 1000:
        rate = 0.50
    elif tier == "platinum" and req.order_amount >= 500:
        rate = 0.25
    elif tier == "silver" and req.order_amount >= 250:
        rate = 0.15
    elif tier == "bronze" and req.order_amount >= 100:
        rate = 0.05
    else:
        rate = 0.0

    discount_val = round(req.order_amount * rate, 2)
    final_amt = round(req.order_amount - discount_val, 2)

    return {
        "order_amount": req.order_amount,
        "member_tier": req.member_tier,
        "discount_rate": rate,
        "discount_applied": discount_val,
        "final_amount": final_amt
    }

@router.get("/rates/convert")
async def mock_convert(
    amount: float = Query(..., gt=0),
    from_curr: str = Query(..., alias="from"),
    to_curr: str = Query(..., alias="to")
):
    rates = {"USD": 1.0, "EUR": 0.92, "GBP": 0.79, "JPY": 155.0}
    f = from_curr.upper()
    t = to_curr.upper()
    if f not in rates or t not in rates:
        raise HTTPException(status_code=400, detail=f"Unsupported currency: {from_curr} or {to_curr}")

    usd = amount / rates[f]
    converted = round(usd * rates[t], 2)
    return {
        "amount": amount,
        "from": f,
        "to": t,
        "converted_amount": converted
    }
