import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Text, Integer, DateTime, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from app.db.session import Base

class Project(Base):
    __tablename__ = "projects"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name = Column(String(255), nullable=False, index=True)
    slug = Column(String(255), unique=True, index=True, nullable=False)
    description = Column(Text, nullable=True)
    language = Column(String(50), default="python", nullable=False)
    framework = Column(String(50), default="pytest")
    repository_type = Column(String(50), default="zip")  # "zip", "git", "sample"
    repository_url = Column(String(500), nullable=True)
    is_demo = Column(Boolean, default=False)
    status = Column(String(50), default="ready")  # "ready", "analyzing", "testing", "archived"
    source_root = Column(String(500), nullable=True)
    total_files = Column(Integer, default=0)
    total_lines = Column(Integer, default=0)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    # Relationships
    source_files = relationship("ProjectSourceFile", back_populates="project", cascade="all, delete-orphan")
    analysis_jobs = relationship("AnalysisJob", back_populates="project", cascade="all, delete-orphan")
    test_cases = relationship("TestCase", back_populates="project", cascade="all, delete-orphan")
    test_runs = relationship("TestRun", back_populates="project", cascade="all, delete-orphan")
    api_specs = relationship("APISpecification", back_populates="project", cascade="all, delete-orphan")
    quality_gates = relationship("QualityGate", back_populates="project", cascade="all, delete-orphan")
    coverage_reports = relationship("CoverageReport", back_populates="project", cascade="all, delete-orphan")
    mutation_runs = relationship("MutationRun", back_populates="project", cascade="all, delete-orphan")

class ProjectSourceFile(Base):
    __tablename__ = "project_source_files"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    project_id = Column(String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    file_path = Column(String(500), nullable=False)  # relative path
    file_name = Column(String(255), nullable=False)
    extension = Column(String(50), nullable=True)
    content = Column(Text, nullable=True)
    line_count = Column(Integer, default=0)
    file_size_bytes = Column(Integer, default=0)
    is_test_file = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    project = relationship("Project", back_populates="source_files")
