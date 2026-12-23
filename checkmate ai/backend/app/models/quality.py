import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Text, Integer, Float, DateTime, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from app.db.session import Base

class CoverageReport(Base):
    __tablename__ = "coverage_reports"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    project_id = Column(String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    test_run_id = Column(String(36), ForeignKey("test_runs.id", ondelete="CASCADE"), nullable=True, index=True)
    total_statements = Column(Integer, default=0)
    covered_statements = Column(Integer, default=0)
    coverage_percentage = Column(Float, default=0.0)
    branch_coverage_percentage = Column(Float, default=0.0)
    file_summaries_json = Column(Text, nullable=True)  # JSON list of per-file coverage
    uncovered_lines_json = Column(Text, nullable=True)  # Map of file -> list of uncovered lines
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    project = relationship("Project", back_populates="coverage_reports")

class MutationRun(Base):
    __tablename__ = "mutation_runs"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    project_id = Column(String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    test_run_id = Column(String(36), ForeignKey("test_runs.id", ondelete="CASCADE"), nullable=True, index=True)
    total_mutants = Column(Integer, default=0)
    killed_mutants = Column(Integer, default=0)
    survived_mutants = Column(Integer, default=0)
    timeout_mutants = Column(Integer, default=0)
    mutation_score = Column(Float, default=0.0)  # (killed / total) * 100
    operators_applied_json = Column(Text, nullable=True)
    mutants_detail_json = Column(Text, nullable=True)  # Details of each mutant
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    project = relationship("Project", back_populates="mutation_runs")

class QualityGate(Base):
    __tablename__ = "quality_gates"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    project_id = Column(String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(255), default="Production Release Gate")
    description = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True)
    min_pass_rate = Column(Float, default=100.0)
    min_coverage = Column(Float, default=80.0)
    min_mutation_score = Column(Float, default=70.0)
    max_critical_findings = Column(Integer, default=0)
    max_high_findings = Column(Integer, default=0)
    last_evaluation_status = Column(String(50), default="not_evaluated", index=True)  # passed, failed, incomplete, not_evaluated
    last_evaluation_summary = Column(Text, nullable=True)
    rules_breakdown_json = Column(Text, nullable=True)  # Evaluated status of each individual gate rule with evidence
    last_evaluated_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    project = relationship("Project", back_populates="quality_gates")

class RunComparison(Base):
    __tablename__ = "run_comparisons"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    project_id = Column(String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    baseline_run_id = Column(String(36), ForeignKey("test_runs.id", ondelete="CASCADE"), nullable=False)
    comparison_run_id = Column(String(36), ForeignKey("test_runs.id", ondelete="CASCADE"), nullable=False)
    newly_failing_json = Column(Text, nullable=True)
    newly_passing_json = Column(Text, nullable=True)
    common_failures_json = Column(Text, nullable=True)
    duration_delta_ms = Column(Float, default=0.0)
    coverage_delta_percentage = Column(Float, default=0.0)
    summary_text = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
