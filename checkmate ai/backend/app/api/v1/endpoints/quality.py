import json
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional

from app.db.session import get_db
from app.models.project import Project, ProjectSourceFile
from app.models.quality import CoverageReport, MutationRun, QualityGate, RunComparison
from app.models.test_run import TestRun
from app.execution.coverage_runner import coverage_runner
from app.execution.mutation_runner import mutation_runner
from app.services.quality_gate_service import quality_gate_service
from app.services.comparison_service import comparison_service

router = APIRouter(tags=["Quality Insights, Gates & Comparison"])

class MeasureCoverageRequest(BaseModel):
    project_id: str

class RunMutationRequest(BaseModel):
    project_id: str
    max_mutants_per_file: Optional[int] = 5

class UpdateGateRequest(BaseModel):
    min_pass_rate: Optional[float] = None
    min_coverage: Optional[float] = None
    min_mutation_score: Optional[float] = None
    max_critical_findings: Optional[int] = None
    max_high_findings: Optional[int] = None

class CompareRunsRequest(BaseModel):
    baseline_run_id: str
    comparison_run_id: str

# Coverage Endpoints
@router.post("/coverage/measure")
def measure_coverage(data: MeasureCoverageRequest, db: Session = Depends(get_db)):
    project = db.query(Project).filter(Project.id == data.project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    sources = db.query(ProjectSourceFile).filter(
        ProjectSourceFile.project_id == project.id,
        ProjectSourceFile.is_test_file == False
    ).all()
    tests = db.query(ProjectSourceFile).filter(
        ProjectSourceFile.project_id == project.id,
        ProjectSourceFile.is_test_file == True
    ).all()

    src_dict = {s.file_path: s.content or "" for s in sources}
    test_dict = {t.file_path: t.content or "" for t in tests}

    cov_res = coverage_runner.measure_coverage_isolated(src_dict, test_dict)
    if not cov_res.get("measured"):
        raise HTTPException(status_code=400, detail=cov_res.get("error", "Coverage measurement failed"))

    # Link to latest test run if available
    latest_run = db.query(TestRun).filter(TestRun.project_id == project.id).order_by(TestRun.created_at.desc()).first()

    report = CoverageReport(
        project_id=project.id,
        test_run_id=latest_run.id if latest_run else None,
        total_statements=cov_res["total_statements"],
        covered_statements=cov_res["covered_statements"],
        coverage_percentage=cov_res["coverage_percentage"],
        branch_coverage_percentage=cov_res["branch_coverage_percentage"],
        file_summaries_json=json.dumps(cov_res["file_summaries"]),
        uncovered_lines_json=json.dumps(cov_res["uncovered_lines"])
    )
    db.add(report)
    db.commit()
    db.refresh(report)

    return report

@router.get("/coverage/reports")
def get_coverage(project_id: str = Query(...), db: Session = Depends(get_db)):
    reports = db.query(CoverageReport).filter(CoverageReport.project_id == project_id).order_by(CoverageReport.created_at.desc()).all()
    return reports

# Mutation Testing Endpoints
@router.post("/mutation/run")
def run_mutation(data: RunMutationRequest, db: Session = Depends(get_db)):
    project = db.query(Project).filter(Project.id == data.project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    sources = db.query(ProjectSourceFile).filter(
        ProjectSourceFile.project_id == project.id,
        ProjectSourceFile.is_test_file == False
    ).all()
    tests = db.query(ProjectSourceFile).filter(
        ProjectSourceFile.project_id == project.id,
        ProjectSourceFile.is_test_file == True
    ).all()

    src_dict = {s.file_path: s.content or "" for s in sources}
    test_dict = {t.file_path: t.content or "" for t in tests}

    res = mutation_runner.run_mutation_analysis(src_dict, test_dict, max_mutants_per_file=data.max_mutants_per_file or 5)

    latest_run = db.query(TestRun).filter(TestRun.project_id == project.id).order_by(TestRun.created_at.desc()).first()

    mut_rec = MutationRun(
        project_id=project.id,
        test_run_id=latest_run.id if latest_run else None,
        total_mutants=res["total_mutants"],
        killed_mutants=res["killed_mutants"],
        survived_mutants=res["survived_mutants"],
        timeout_mutants=res["timeout_mutants"],
        mutation_score=res["mutation_score"],
        operators_applied_json=json.dumps(res["operators_supported"]),
        mutants_detail_json=json.dumps(res["mutants"])
    )
    db.add(mut_rec)
    db.commit()
    db.refresh(mut_rec)

    return mut_rec

@router.get("/mutation/runs")
def list_mutation_runs(project_id: str = Query(...), db: Session = Depends(get_db)):
    return db.query(MutationRun).filter(MutationRun.project_id == project_id).order_by(MutationRun.created_at.desc()).all()

# Quality Gates Endpoints
@router.get("/quality-gates")
def get_gate(project_id: str = Query(...), db: Session = Depends(get_db)):
    gate = db.query(QualityGate).filter(QualityGate.project_id == project_id).first()
    if not gate:
        # Create default
        gate = QualityGate(
            project_id=project_id,
            name="Production Release Gate",
            description="Enforces 100% pass rate, >= 80% coverage, and zero critical defects.",
            min_pass_rate=100.0,
            min_coverage=80.0,
            min_mutation_score=70.0,
            max_critical_findings=0,
            max_high_findings=0
        )
        db.add(gate)
        db.commit()
        db.refresh(gate)
    return gate

@router.put("/quality-gates/{gate_id}")
def update_gate(gate_id: str, data: UpdateGateRequest, db: Session = Depends(get_db)):
    gate = db.query(QualityGate).filter(QualityGate.id == gate_id).first()
    if not gate:
        raise HTTPException(status_code=404, detail="QualityGate not found")

    if data.min_pass_rate is not None:
        gate.min_pass_rate = data.min_pass_rate
    if data.min_coverage is not None:
        gate.min_coverage = data.min_coverage
    if data.min_mutation_score is not None:
        gate.min_mutation_score = data.min_mutation_score
    if data.max_critical_findings is not None:
        gate.max_critical_findings = data.max_critical_findings
    if data.max_high_findings is not None:
        gate.max_high_findings = data.max_high_findings

    db.commit()
    db.refresh(gate)
    return gate

@router.post("/quality-gates/{gate_id}/evaluate")
def evaluate_gate(gate_id: str, db: Session = Depends(get_db)):
    try:
        res = quality_gate_service.evaluate_gate(db, gate_id)
        return res
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

# Comparison Endpoints
@router.post("/comparison/compare")
def compare_runs(data: CompareRunsRequest, db: Session = Depends(get_db)):
    try:
        res = comparison_service.compare_test_runs(db, data.baseline_run_id, data.comparison_run_id)
        return res
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/comparison")
def list_comparisons(project_id: str = Query(...), db: Session = Depends(get_db)):
    return db.query(RunComparison).filter(RunComparison.project_id == project_id).order_by(RunComparison.created_at.desc()).all()
