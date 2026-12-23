import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Text, Integer, Float, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from app.db.session import Base

class TestRun(Base):
    __tablename__ = "test_runs"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    project_id = Column(String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    trigger_type = Column(String(50), default="manual")  # manual, suite, single, verification, ci
    status = Column(String(50), default="queued", index=True)  # queued, running, passed, failed, cancelled, error
    environment = Column(String(50), default="isolated_subprocess")
    total_tests = Column(Integer, default=0)
    passed_count = Column(Integer, default=0)
    failed_count = Column(Integer, default=0)
    skipped_count = Column(Integer, default=0)
    error_count = Column(Integer, default=0)
    duration_ms = Column(Float, default=0.0)
    execution_logs = Column(Text, nullable=True)
    started_at = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    project = relationship("Project", back_populates="test_runs")
    results = relationship("TestResult", back_populates="test_run", cascade="all, delete-orphan")
    artifacts = relationship("ExecutionArtifact", back_populates="test_run", cascade="all, delete-orphan")
    investigations = relationship("FailureInvestigation", back_populates="test_run", cascade="all, delete-orphan")

class TestResult(Base):
    __tablename__ = "test_results"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    test_run_id = Column(String(36), ForeignKey("test_runs.id", ondelete="CASCADE"), nullable=False, index=True)
    test_case_id = Column(String(36), ForeignKey("test_cases.id", ondelete="SET NULL"), nullable=True, index=True)
    test_name = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=True)
    status = Column(String(50), default="passed", index=True)  # passed, failed, skipped, error
    duration_ms = Column(Float, default=0.0)
    failure_category = Column(String(100), nullable=True)  # AssertionError, KeyError, ZeroDivisionError, etc.
    error_message = Column(Text, nullable=True)
    stack_trace = Column(Text, nullable=True)
    failed_assertion = Column(Text, nullable=True)
    expected_output = Column(Text, nullable=True)
    actual_output = Column(Text, nullable=True)
    source_file = Column(String(500), nullable=True)
    source_line = Column(Integer, nullable=True)
    stdout = Column(Text, nullable=True)
    stderr = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    test_run = relationship("TestRun", back_populates="results")
    test_case = relationship("TestCase", back_populates="results")
    investigation = relationship("FailureInvestigation", back_populates="test_result", uselist=False, cascade="all, delete-orphan")

class ExecutionArtifact(Base):
    __tablename__ = "execution_artifacts"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    test_run_id = Column(String(36), ForeignKey("test_runs.id", ondelete="CASCADE"), nullable=False, index=True)
    artifact_type = Column(String(50), nullable=False)  # log, junit_xml, coverage_json, screenshot
    file_name = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_size_bytes = Column(Integer, default=0)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    test_run = relationship("TestRun", back_populates="artifacts")
