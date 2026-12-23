import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Text, Integer, DateTime, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from app.db.session import Base

class TestCase(Base):
    __tablename__ = "test_cases"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    project_id = Column(String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    test_type = Column(String(50), default="unit", index=True)  # unit, integration, api, browser, boundary, security, regression
    target_file = Column(String(500), nullable=False)
    target_symbol = Column(String(255), nullable=True)  # function, class, endpoint
    preconditions = Column(Text, nullable=True)
    input_data = Column(Text, nullable=True)
    steps_summary = Column(Text, nullable=True)
    expected_outcome = Column(Text, nullable=True)
    test_code = Column(Text, nullable=False)
    framework = Column(String(50), default="pytest")
    is_ai_generated = Column(Boolean, default=False)
    generation_model = Column(String(100), nullable=True)
    review_status = Column(String(50), default="draft", index=True)  # draft, reviewed, accepted, rejected
    reviewed_at = Column(DateTime, nullable=True)
    reviewed_by = Column(String(255), nullable=True)
    last_execution_status = Column(String(50), default="untested", index=True)  # untested, passed, failed, error
    version = Column(Integer, default=1)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    project = relationship("Project", back_populates="test_cases")
    versions = relationship("TestVersion", back_populates="test_case", cascade="all, delete-orphan")
    results = relationship("TestResult", back_populates="test_case")

class TestVersion(Base):
    __tablename__ = "test_versions"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    test_case_id = Column(String(36), ForeignKey("test_cases.id", ondelete="CASCADE"), nullable=False, index=True)
    version_number = Column(Integer, nullable=False)
    test_code = Column(Text, nullable=False)
    change_summary = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    test_case = relationship("TestCase", back_populates="versions")
