import json
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List, Dict, Any

from app.db.session import get_db
from app.models.browser_testing import BrowserScenario, BrowserRunResult
from app.services.browser_testing_service import browser_testing_service

router = APIRouter(prefix="/browser-testing", tags=["Browser Testing Workspace"])

class CreateScenarioRequest(BaseModel):
    project_id: str
    name: str
    description: Optional[str] = None
    target_url: str
    browser: str = "chromium"
    viewport_width: int = 1280
    viewport_height: int = 720
    steps: List[Dict[str, Any]]

@router.post("/scenarios")
def create_scenario(data: CreateScenarioRequest, db: Session = Depends(get_db)):
    scenario = BrowserScenario(
        project_id=data.project_id,
        name=data.name,
        description=data.description,
        target_url=data.target_url,
        browser=data.browser,
        viewport_width=data.viewport_width,
        viewport_height=data.viewport_height,
        steps_json=json.dumps(data.steps)
    )
    db.add(scenario)
    db.commit()
    db.refresh(scenario)
    return scenario

@router.get("/scenarios")
def list_scenarios(project_id: str = Query(...), db: Session = Depends(get_db)):
    return db.query(BrowserScenario).filter(BrowserScenario.project_id == project_id).all()

@router.post("/execute/{scenario_id}")
async def execute_scenario(scenario_id: str, db: Session = Depends(get_db)):
    try:
        run_res = await browser_testing_service.execute_scenario(db, scenario_id)
        return run_res
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/results/{scenario_id}")
def list_scenario_results(scenario_id: str, db: Session = Depends(get_db)):
    return db.query(BrowserRunResult).filter(BrowserRunResult.scenario_id == scenario_id).order_by(BrowserRunResult.created_at.desc()).all()
