from typing import Optional, List, Any
import json
import shutil
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.activity import ActivityEvent, Notification, IntegrationConfig, SystemSetting
from app.models.project import Project
from app.models.test_run import TestRun
from app.models.analysis import AnalysisFinding
from app.agents.qa_agent import qa_agent

router = APIRouter(prefix="/system", tags=["System, Activity & Integrations"])

@router.get("/activity")
def list_activity(project_id: Optional[str] = None, limit: int = 50, db: Session = Depends(get_db)):
    query = db.query(ActivityEvent)
    if project_id:
        query = query.filter(ActivityEvent.project_id == project_id)
    return query.order_by(ActivityEvent.created_at.desc()).limit(limit).all()

@router.get("/notifications")
def list_notifications(db: Session = Depends(get_db)):
    return db.query(Notification).order_by(Notification.created_at.desc()).limit(20).all()

@router.post("/notifications/mark-all-read")
def mark_notifications_read(db: Session = Depends(get_db)):
    db.query(Notification).update({Notification.is_read: True})
    db.commit()
    return {"success": True}

@router.get("/integrations")
async def get_integrations_status(db: Session = Depends(get_db)):
    # 1. Ollama check
    is_ollama, models, msg = await qa_agent.check_ollama()
    
    # 2. Docker check
    from app.execution.docker_runner import docker_runner
    docker_ok, docker_msg = docker_runner.check_docker_availability()
    
    # 3. Git check
    has_git = bool(shutil.which("git"))

    return [
        {
            "id": "ollama",
            "name": "Ollama Local LLM Inference",
            "description": "Local offline AI model execution for autonomous test generation & failure root-cause analysis.",
            "status": "connected" if is_ollama else "disconnected",
            "status_message": msg,
            "models_available": models,
            "configured_model": qa_agent.model
        },
        {
            "id": "isolated_sandbox",
            "name": "Isolated Execution Sandbox",
            "description": "Subprocess isolation with resource timeouts, path validation, and memory boundaries.",
            "status": "connected",
            "status_message": "Active (Local subprocess sandbox engine)."
        },
        {
            "id": "docker_sandbox",
            "name": "Docker Container Sandbox",
            "description": "Ephemeral container sandbox for running untrusted source code in air-gapped isolation.",
            "status": "connected" if docker_ok else "disconnected",
            "status_message": docker_msg
        },
        {
            "id": "git_vcs",
            "name": "Git Repository Engine",
            "description": "Safe read-only cloning and revision inspection.",
            "status": "connected" if has_git else "disconnected",
            "status_message": "Git version control available." if has_git else "Git not found."
        }
    ]

@router.get("/overview-stats")
def get_overview_dashboard_stats(db: Session = Depends(get_db)):
    total_projects = db.query(Project).count()
    all_runs = db.query(TestRun).order_by(TestRun.created_at.desc()).limit(20).all()

    total_runs = db.query(TestRun).count()
    total_passed = sum(r.passed_count for r in all_runs)
    total_failed = sum(r.failed_count for r in all_runs)
    total_skipped = sum(r.skipped_count for r in all_runs)

    critical_findings = db.query(AnalysisFinding).filter(AnalysisFinding.severity == "critical").count()
    high_findings = db.query(AnalysisFinding).filter(AnalysisFinding.severity == "high").count()
    medium_findings = db.query(AnalysisFinding).filter(AnalysisFinding.severity == "medium").count()
    low_findings = db.query(AnalysisFinding).filter(AnalysisFinding.severity == "low").count()

    recent_failures = []
    for r in all_runs:
        if r.failed_count > 0:
            for item in r.results:
                if item.status == "failed":
                    recent_failures.append({
                        "result_id": item.id,
                        "run_id": r.id,
                        "test_name": item.test_name,
                        "category": item.failure_category or "AssertionError",
                        "error_message": item.error_message,
                        "created_at": item.created_at.isoformat() if item.created_at else None
                    })
                    if len(recent_failures) >= 5:
                        break
        if len(recent_failures) >= 5:
            break

    # Build execution trends
    trends = []
    for r in reversed(all_runs[:10]):
        trends.append({
            "run_id": r.id[:6],
            "passed": r.passed_count,
            "failed": r.failed_count,
            "duration": round(r.duration_ms / 1000, 2)
        })

    return {
        "total_projects": total_projects,
        "total_runs": total_runs,
        "total_passed": total_passed,
        "total_failed": total_failed,
        "total_skipped": total_skipped,
        "critical_findings": critical_findings,
        "high_findings": high_findings,
        "medium_findings": medium_findings,
        "low_findings": low_findings,
        "recent_failures": recent_failures,
        "execution_trends": trends
    }

class SettingUpdateRequest(BaseModel):
    ollama_url: Optional[str] = None
    ollama_model: Optional[str] = None
    execution_timeout_seconds: Optional[int] = None
    sandbox_mode: Optional[str] = None

@router.get("/settings")
def get_system_settings(db: Session = Depends(get_db)):
    settings_records = db.query(SystemSetting).all()
    res = {
        "ollama_url": qa_agent.ollama_url,
        "ollama_model": qa_agent.model,
        "execution_timeout_seconds": 30,
        "sandbox_mode": "subprocess_isolated"
    }
    for s in settings_records:
        try:
            res[s.key] = json.loads(s.value_json)
        except Exception:
            res[s.key] = s.value_json
    return res

@router.post("/settings")
def update_system_settings(data: SettingUpdateRequest, db: Session = Depends(get_db)):
    if data.ollama_url is not None:
        qa_agent.ollama_url = data.ollama_url
        _save_setting(db, "ollama_url", data.ollama_url)
    if data.ollama_model is not None:
        qa_agent.model = data.ollama_model
        _save_setting(db, "ollama_model", data.ollama_model)
    if data.execution_timeout_seconds is not None:
        _save_setting(db, "execution_timeout_seconds", data.execution_timeout_seconds)
    if data.sandbox_mode is not None:
        _save_setting(db, "sandbox_mode", data.sandbox_mode)
    
    return get_system_settings(db)

def _save_setting(db: Session, key: str, value: Any):
    rec = db.query(SystemSetting).filter(SystemSetting.key == key).first()
    if not rec:
        rec = SystemSetting(key=key, value_json=json.dumps(value))
        db.add(rec)
    else:
        rec.value_json = json.dumps(value)
    db.commit()
