import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Text, Float, DateTime, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from app.db.session import Base

class FailureInvestigation(Base):
    __tablename__ = "failure_investigations"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    test_result_id = Column(String(36), ForeignKey("test_results.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    test_run_id = Column(String(36), ForeignKey("test_runs.id", ondelete="CASCADE"), nullable=False, index=True)
    failure_category = Column(String(100), nullable=False)  # AssertionError, KeyError, IndexError, Timeout, etc.
    likely_cause = Column(Text, nullable=False)
    evidence_summary = Column(Text, nullable=False)  # Strict factual execution evidence
    inference_explanation = Column(Text, nullable=False)  # Hypothesized reasoning
    confidence_score = Column(Float, default=0.85)  # 0.0 to 1.0
    recommended_steps = Column(Text, nullable=True)  # Bulleted next investigation steps
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    test_result = relationship("TestResult", back_populates="investigation")
    test_run = relationship("TestRun", back_populates="investigations")
    patches = relationship("SuggestedPatch", back_populates="investigation", cascade="all, delete-orphan")

class SuggestedPatch(Base):
    __tablename__ = "suggested_patches"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    investigation_id = Column(String(36), ForeignKey("failure_investigations.id", ondelete="CASCADE"), nullable=False, index=True)
    project_id = Column(String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    file_path = Column(String(500), nullable=False)
    original_code = Column(Text, nullable=False)
    proposed_patch = Column(Text, nullable=False)
    unified_diff = Column(Text, nullable=False)
    rationale = Column(Text, nullable=False)
    potential_risks = Column(Text, nullable=True)
    review_status = Column(String(50), default="pending", index=True)  # pending, accepted, rejected, verified
    applied_at = Column(DateTime, nullable=True)
    verified_at = Column(DateTime, nullable=True)
    verification_test_run_id = Column(String(36), nullable=True)
    verification_passed = Column(Boolean, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    investigation = relationship("FailureInvestigation", back_populates="patches")
