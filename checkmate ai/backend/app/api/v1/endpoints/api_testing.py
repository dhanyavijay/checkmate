from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List

from app.db.session import get_db
from app.models.api_testing import APISpecification, APITestCase, APIExecutionResult
from app.services.api_testing_service import api_testing_service

router = APIRouter(prefix="/api-testing", tags=["API Testing Workspace"])

class ImportSpecRequest(BaseModel):
    project_id: str
    title: str
    spec_content: str
    base_url: Optional[str] = "http://127.0.0.1:8000/api/v1/mock-service"

class ExecuteRequest(BaseModel):
    base_url_override: Optional[str] = None

@router.post("/import-spec")
def import_spec(data: ImportSpecRequest, db: Session = Depends(get_db)):
    try:
        spec = api_testing_service.parse_and_store_spec(
            db=db,
            project_id=data.project_id,
            title=data.title,
            spec_content=data.spec_content,
            base_url=data.base_url or "http://127.0.0.1:8000/api/v1/mock-service"
        )
        return {
            "spec_id": spec.id,
            "title": spec.title,
            "endpoints_count": spec.endpoints_count,
            "message": f"Imported spec with {spec.endpoints_count} operations and generated test cases."
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/specs")
def list_specs(project_id: str = Query(...), db: Session = Depends(get_db)):
    return db.query(APISpecification).filter(APISpecification.project_id == project_id).all()

@router.get("/cases")
def list_cases(spec_id: str = Query(...), db: Session = Depends(get_db)):
    return db.query(APITestCase).filter(APITestCase.spec_id == spec_id).all()

@router.post("/execute/{test_case_id}")
async def execute_case(test_case_id: str, data: Optional[ExecuteRequest] = None, db: Session = Depends(get_db)):
    try:
        override = data.base_url_override if data else None
        res = await api_testing_service.execute_api_test(db, test_case_id, base_url_override=override)
        return res
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/execute-all/{spec_id}")
async def execute_all_cases(spec_id: str, data: Optional[ExecuteRequest] = None, db: Session = Depends(get_db)):
    cases = db.query(APITestCase).filter(APITestCase.spec_id == spec_id).all()
    override = data.base_url_override if data else None
    results = []
    for c in cases:
        r = await api_testing_service.execute_api_test(db, c.id, base_url_override=override)
        results.append({
            "test_case_id": c.id,
            "name": c.name,
            "status": r.status,
            "status_code": r.status_code,
            "duration_ms": r.response_time_ms
        })
    return {
        "spec_id": spec_id,
        "total_executed": len(results),
        "results": results
    }
