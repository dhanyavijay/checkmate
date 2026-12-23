from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel

from app.db.session import get_db
from app.models.project import Project, ProjectSourceFile
from app.models.test_run import TestRun, TestResult
from app.models.test_case import TestCase
from app.models.activity import ActivityEvent
from app.execution.sandbox_runner import sandbox_runner

router = APIRouter(prefix="/execution", tags=["Test Execution Center"])

from app.execution.docker_runner import DockerUnavailableError
from app.core.config import settings

class TriggerRunRequest(BaseModel):
    project_id: str
    target_test_id: Optional[str] = None
    target_test_file: Optional[str] = None
    mode: Optional[str] = None  # "docker" or "subprocess_sandbox"

@router.post("/run")
def trigger_test_run(data: TriggerRunRequest, db: Session = Depends(get_db)):
    project = db.query(Project).filter(Project.id == data.project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    # Fetch source files & test files
    source_files = db.query(ProjectSourceFile).filter(
        ProjectSourceFile.project_id == project.id,
        ProjectSourceFile.is_test_file == False
    ).all()
    test_files = db.query(ProjectSourceFile).filter(
        ProjectSourceFile.project_id == project.id,
        ProjectSourceFile.is_test_file == True
    ).all()

    src_dict = {s.file_path: s.content or "" for s in source_files}
    test_dict = {t.file_path: t.content or "" for t in test_files}

    selected_mode = data.mode or settings.EXECUTION_MODE
    env_name = "docker_container" if selected_mode == "docker" else "isolated_subprocess"

    # Initialize TestRun record in DB
    run_rec = TestRun(
        project_id=project.id,
        trigger_type="single" if data.target_test_id else "suite",
        status="running",
        environment=env_name,
        started_at=datetime.now(timezone.utc)
    )
    db.add(run_rec)
    db.commit()
    db.refresh(run_rec)

    # Execute in designated sandbox mode
    try:
        exec_res = sandbox_runner.run_tests(
            project_source_files=src_dict,
            test_files=test_dict,
            run_id=run_rec.id,
            target_test_file=data.target_test_file,
            mode=selected_mode
        )
    except DockerUnavailableError as e:
        run_rec.status = "error"
        run_rec.exit_code = -1
        run_rec.duration_ms = 0.0
        run_rec.completed_at = datetime.now(timezone.utc)
        run_rec.error_count = 1
        run_rec.execution_logs = f"DOCKER EXECUTION ERROR: {str(e)}"
        
        err_result = TestResult(
            test_run_id=run_rec.id,
            test_name="Docker_Daemon_Unavailable",
            file_path="environment",
            status="error",
            duration_ms=0.0,
            failure_category="DockerUnavailable",
            error_message=str(e),
            stack_trace=None
        )
        db.add(err_result)
        db.commit()
        db.refresh(run_rec)
        raise HTTPException(
            status_code=503,
            detail=f"Docker container sandbox unavailable: {str(e)}"
        )

    # Persist results in PostgreSQL
    run_rec.status = exec_res["status"]
    run_rec.exit_code = exec_res["exit_code"]
    run_rec.duration_ms = exec_res["duration_ms"]
    run_rec.completed_at = exec_res["completed_at"]
    run_rec.total_tests = exec_res["total_tests"]
    run_rec.passed_count = exec_res["passed_count"]
    run_rec.failed_count = exec_res["failed_count"]
    run_rec.error_count = exec_res["error_count"]
    run_rec.skipped_count = exec_res["skipped_count"]
    run_rec.execution_logs = exec_res["execution_logs"]

    # Match each result and persist
    for item in exec_res["test_results"]:
        # Find matching test_case if possible
        tc = db.query(TestCase).filter(
            TestCase.project_id == project.id,
            TestCase.title == item["test_name"]
        ).first()

        res_rec = TestResult(
            test_run_id=run_rec.id,
            test_case_id=tc.id if tc else None,
            test_name=item["test_name"],
            file_path=item.get("file_path"),
            status=item["status"],
            duration_ms=item.get("duration_ms", 0.0),
            failure_category=item.get("failure_category"),
            error_message=item.get("error_message"),
            stack_trace=item.get("stack_trace"),
            failed_assertion=item.get("failed_assertion"),
            expected_output=item.get("expected_output"),
            actual_output=item.get("actual_output"),
            source_file=item.get("source_file"),
            source_line=item.get("source_line")
        )
        db.add(res_rec)

        if tc:
            tc.last_execution_status = item["status"]

    # Record event
    event = ActivityEvent(
        project_id=project.id,
        event_type="test_run_completed",
        title=f"Test Run Completed: {run_rec.status.upper()}",
        description=f"Run {run_rec.id[:8]} finished with {run_rec.passed_count} passed, {run_rec.failed_count} failed in {round(run_rec.duration_ms)}ms."
    )
    db.add(event)

    db.commit()
    db.refresh(run_rec)

    return {
        "run_id": run_rec.id,
        "environment": run_rec.environment,
        "status": run_rec.status,
        "duration_ms": run_rec.duration_ms,
        "total_tests": run_rec.total_tests,
        "passed": run_rec.passed_count,
        "failed": run_rec.failed_count,
        "errors": run_rec.error_count
    }

@router.get("/runs")
def list_runs(project_id: str = Query(...), db: Session = Depends(get_db)):
    runs = db.query(TestRun).filter(TestRun.project_id == project_id).order_by(TestRun.created_at.desc()).all()
    return runs

@router.get("/runs/{run_id}")
def get_run(run_id: str, db: Session = Depends(get_db)):
    run_rec = db.query(TestRun).filter(TestRun.id == run_id).first()
    if not run_rec:
        raise HTTPException(status_code=404, detail="TestRun not found")
    
    results = db.query(TestResult).filter(TestResult.test_run_id == run_id).all()
    return {
        "run": run_rec,
        "results": results
    }

@router.get("/results/{result_id}")
def get_test_result(result_id: str, db: Session = Depends(get_db)):
    res = db.query(TestResult).filter(TestResult.id == result_id).first()
    if not res:
        raise HTTPException(status_code=404, detail="TestResult not found")
    return res
