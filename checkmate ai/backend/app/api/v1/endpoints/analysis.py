from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel

from app.db.session import get_db
from app.models.project import Project, ProjectSourceFile
from app.models.analysis import AnalysisJob, AnalysisFinding
from app.models.activity import ActivityEvent
from app.analyzers.ast_analyzer import analyze_python_source

router = APIRouter(prefix="/analysis", tags=["Code Analysis & Risk Discovery"])

class AnalysisRunRequest(BaseModel):
    project_id: str

@router.post("/run")
def trigger_analysis(data: AnalysisRunRequest, db: Session = Depends(get_db)):
    project = db.query(Project).filter(Project.id == data.project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    job = AnalysisJob(
        project_id=project.id,
        status="running",
        started_at=datetime.now(timezone.utc)
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    # Fetch source files
    source_files = db.query(ProjectSourceFile).filter(
        ProjectSourceFile.project_id == project.id,
        ProjectSourceFile.is_test_file == False
    ).all()

    # Clear old findings for this project
    db.query(AnalysisFinding).filter(AnalysisFinding.project_id == project.id).delete()

    critical_cnt = 0
    high_cnt = 0
    medium_cnt = 0
    low_cnt = 0
    total_findings = 0
    logs = [f"Starting static code analysis for project '{project.name}'..."]

    for src in source_files:
        if not src.file_path.endswith(".py"):
            continue

        logs.append(f"Analyzing AST for: {src.file_path}")
        analysis_res = analyze_python_source(src.file_path, src.content or "")

        for f in analysis_res.get("findings", []):
            finding = AnalysisFinding(
                job_id=job.id,
                project_id=project.id,
                file_path=f["file_path"],
                line_number=f["line_number"],
                column_number=f["column_number"],
                severity=f["severity"],
                category=f["category"],
                rule_id=f["rule_id"],
                title=f["title"],
                description=f["description"],
                code_snippet=f["code_snippet"],
                evidence=f["evidence"],
                suggested_fix_strategy=f["suggested_fix_strategy"],
                is_static_analysis_confirmed=f["is_static_analysis_confirmed"],
                is_ai_hypothesis=f["is_ai_hypothesis"]
            )
            db.add(finding)
            total_findings += 1

            sev = f["severity"].lower()
            if sev == "critical":
                critical_cnt += 1
            elif sev == "high":
                high_cnt += 1
            elif sev == "medium":
                medium_cnt += 1
            else:
                low_cnt += 1

    job.status = "completed"
    job.total_files_analyzed = len(source_files)
    job.critical_count = critical_cnt
    job.high_count = high_cnt
    job.medium_count = medium_cnt
    job.low_count = low_cnt
    job.completed_at = datetime.now(timezone.utc)
    job.log_output = "\n".join(logs)

    event = ActivityEvent(
        project_id=project.id,
        event_type="analysis_completed",
        title="Code Analysis Completed",
        description=f"Identified {total_findings} findings ({critical_cnt} critical, {high_cnt} high, {medium_cnt} medium)."
    )
    db.add(event)

    db.commit()
    db.refresh(job)

    return {
        "job_id": job.id,
        "status": job.status,
        "total_files": len(source_files),
        "total_findings": total_findings,
        "critical": critical_cnt,
        "high": high_cnt,
        "medium": medium_cnt,
        "low": low_cnt
    }

@router.get("/jobs")
def list_jobs(project_id: str = Query(...), db: Session = Depends(get_db)):
    jobs = db.query(AnalysisJob).filter(AnalysisJob.project_id == project_id).order_by(AnalysisJob.created_at.desc()).all()
    return jobs

@router.get("/findings")
def list_findings(
    project_id: str = Query(...),
    severity: Optional[str] = None,
    category: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(AnalysisFinding).filter(AnalysisFinding.project_id == project_id)
    if severity:
        query = query.filter(AnalysisFinding.severity == severity.lower())
    if category:
        query = query.filter(AnalysisFinding.category == category.lower())
    
    findings = query.order_by(AnalysisFinding.created_at.desc()).all()
    return findings
