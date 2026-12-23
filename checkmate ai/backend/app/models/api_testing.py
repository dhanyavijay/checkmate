import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Text, Integer, Float, DateTime, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from app.db.session import Base

class APISpecification(Base):
    __tablename__ = "api_specifications"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    project_id = Column(String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    version = Column(String(50), default="1.0.0")
    spec_type = Column(String(50), default="openapi3")  # openapi3, swagger2
    raw_content = Column(Text, nullable=False)
    base_url = Column(String(500), nullable=True)
    endpoints_count = Column(Integer, default=0)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    project = relationship("Project", back_populates="api_specs")
    test_cases = relationship("APITestCase", back_populates="specification", cascade="all, delete-orphan")

class APITestCase(Base):
    __tablename__ = "api_test_cases"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    spec_id = Column(String(36), ForeignKey("api_specifications.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    category = Column(String(50), default="positive")  # positive, negative, boundary, schema_validation, security
    endpoint = Column(String(500), nullable=False)
    method = Column(String(10), default="GET")
    headers_json = Column(Text, nullable=True)
    query_params_json = Column(Text, nullable=True)
    path_params_json = Column(Text, nullable=True)
    request_body = Column(Text, nullable=True)
    auth_type = Column(String(50), default="none")  # none, bearer, basic, api_key
    auth_config_json = Column(Text, nullable=True)
    expected_status = Column(Integer, default=200)
    assertions_json = Column(Text, nullable=True)  # List of assertions: status_code, body_contains, json_path, header_exists
    last_status = Column(String(50), default="untested")  # untested, passed, failed, error
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    specification = relationship("APISpecification", back_populates="test_cases")
    results = relationship("APIExecutionResult", back_populates="test_case", cascade="all, delete-orphan")

class APIExecutionResult(Base):
    __tablename__ = "api_execution_results"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    test_case_id = Column(String(36), ForeignKey("api_test_cases.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String(50), default="passed", index=True)  # passed, failed, error
    status_code = Column(Integer, nullable=True)
    response_time_ms = Column(Float, default=0.0)
    response_headers_json = Column(Text, nullable=True)
    response_body = Column(Text, nullable=True)
    assertions_passed = Column(Boolean, default=True)
    failed_assertions_json = Column(Text, nullable=True)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    test_case = relationship("APITestCase", back_populates="results")
