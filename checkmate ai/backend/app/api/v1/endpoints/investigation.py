from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.investigation import FailureInvestigation
from app.models.test_run import TestResult
from app.services.investigation_service import investigation_service

router = APIRouter(prefix="/investigation", tags=["Failure Investigation & Root-Cause Assistance"])

@router.post("/{test_result_id}")
def investigate_failure(test_result_id: str, db: Session = Depends(get_db)):
    try:
        inv = investigation_service.investigate_test_failure(db, test_result_id)
        # Fetch associated patches
        patches = inv.patches
        return {
            "investigation": inv,
            "patches": patches
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/{test_result_id}")
def get_investigation(test_result_id: str, db: Session = Depends(get_db)):
    inv = db.query(FailureInvestigation).filter(FailureInvestigation.test_result_id == test_result_id).first()
    if not inv:
        # Auto-trigger if result exists and failed
        res = db.query(TestResult).filter(TestResult.id == test_result_id).first()
        if res and res.status in ("failed", "error"):
            inv = investigation_service.investigate_test_failure(db, test_result_id)
        else:
            raise HTTPException(status_code=404, detail="Investigation not found for this test result.")
    
    return {
        "investigation": inv,
        "patches": inv.patches
    }
