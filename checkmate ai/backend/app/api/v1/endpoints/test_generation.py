import json
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel

from app.db.session import get_db
from app.models.project import Project, ProjectSourceFile
from app.models.test_case import TestCase, TestVersion
from app.models.activity import ActivityEvent
from app.agents.qa_agent import qa_agent
from app.analyzers.ast_analyzer import analyze_python_source

router = APIRouter(prefix="/test-generation", tags=["Test Generation Studio"])

class GeneratePlanRequest(BaseModel):
    project_id: str
    target_file: str

class CreateTestCaseRequest(BaseModel):
    project_id: str
    title: str
    test_type: str = "unit"
    target_file: str
    target_symbol: Optional[str] = None
    preconditions: Optional[str] = None
    input_data: Optional[str] = None
    steps_summary: Optional[str] = None
    expected_outcome: Optional[str] = None
    test_code: str

class ReviewTestRequest(BaseModel):
    review_status: str  # accepted, rejected, reviewed

@router.post("/plan")
async def generate_plan(data: GeneratePlanRequest, db: Session = Depends(get_db)):
    project = db.query(Project).filter(Project.id == data.project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    src = db.query(ProjectSourceFile).filter(
        ProjectSourceFile.project_id == project.id,
        ProjectSourceFile.file_path == data.target_file
    ).first()
    if not src:
        raise HTTPException(status_code=404, detail=f"Source file '{data.target_file}' not found")

    analysis = analyze_python_source(src.file_path, src.content or "")
    functions = analysis.get("functions", [])

    plan = await qa_agent.generate_test_plan(src.file_path, src.content or "", functions)
    return plan

@router.post("/tests")
def create_test_case(data: CreateTestCaseRequest, db: Session = Depends(get_db)):
    tc = TestCase(
        project_id=data.project_id,
        title=data.title,
        test_type=data.test_type,
        target_file=data.target_file,
        target_symbol=data.target_symbol,
        preconditions=data.preconditions,
        input_data=data.input_data,
        steps_summary=data.steps_summary,
        expected_outcome=data.expected_outcome,
        test_code=data.test_code,
        review_status="draft",
        version=1
    )
    db.add(tc)
    db.commit()
    db.refresh(tc)

    # Save version 1
    ver = TestVersion(
        test_case_id=tc.id,
        version_number=1,
        test_code=tc.test_code,
        change_summary="Initial generated draft"
    )
    db.add(ver)
    db.commit()

    return tc

@router.get("/tests")
def list_tests(
    project_id: str = Query(...),
    test_type: Optional[str] = None,
    review_status: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(TestCase).filter(TestCase.project_id == project_id)
    if test_type:
        query = query.filter(TestCase.test_type == test_type.lower())
    if review_status:
        query = query.filter(TestCase.review_status == review_status.lower())
    return query.order_by(TestCase.created_at.desc()).all()

@router.get("/tests/{test_id}")
def get_test(test_id: str, db: Session = Depends(get_db)):
    tc = db.query(TestCase).filter(TestCase.id == test_id).first()
    if not tc:
        raise HTTPException(status_code=404, detail="Test case not found")
    return tc

@router.patch("/tests/{test_id}/review")
def review_test(test_id: str, data: ReviewTestRequest, db: Session = Depends(get_db)):
    tc = db.query(TestCase).filter(TestCase.id == test_id).first()
    if not tc:
        raise HTTPException(status_code=404, detail="Test case not found")

    tc.review_status = data.review_status.lower()
    tc.reviewed_at = datetime.now(timezone.utc)
    tc.reviewed_by = "Lead QA Architect"

    # If accepted, sync test into project source files so it is executed in the test runner
    if tc.review_status == "accepted" and tc.test_code:
        test_filename = f"tests/test_gen_{tc.target_symbol or 'suite'}_{tc.id[:6]}.py"
        existing_file = db.query(ProjectSourceFile).filter(
            ProjectSourceFile.project_id == tc.project_id,
            ProjectSourceFile.file_path == test_filename
        ).first()
        if not existing_file:
            new_file = ProjectSourceFile(
                project_id=tc.project_id,
                file_path=test_filename,
                file_name=test_filename.split("/")[-1],
                extension="py",
                content=tc.test_code,
                line_count=len(tc.test_code.splitlines()),
                file_size_bytes=len(tc.test_code.encode("utf-8")),
                is_test_file=True
            )
            db.add(new_file)
        else:
            existing_file.content = tc.test_code
            existing_file.line_count = len(tc.test_code.splitlines())
            existing_file.file_size_bytes = len(tc.test_code.encode("utf-8"))

    db.commit()
    db.refresh(tc)

    event = ActivityEvent(
        project_id=tc.project_id,
        event_type="test_reviewed",
        title=f"Test '{tc.title}' Review: {tc.review_status.upper()}",
        description=f"Status updated to {tc.review_status}."
    )
    db.add(event)
    db.commit()

    return tc
