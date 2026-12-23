import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Text, Integer, Float, DateTime, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from app.db.session import Base

class BrowserScenario(Base):
    __tablename__ = "browser_scenarios"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    project_id = Column(String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    target_url = Column(String(500), nullable=False)
    browser = Column(String(50), default="chromium")  # chromium, firefox, webkit
    viewport_width = Column(Integer, default=1280)
    viewport_height = Column(Integer, default=720)
    steps_json = Column(Text, nullable=False)  # JSON array of action steps: { action: "goto" | "click" | "fill" | "assert_text", ... }
    last_run_status = Column(String(50), default="untested", index=True)  # untested, passed, failed, error
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    runs = relationship("BrowserRunResult", back_populates="scenario", cascade="all, delete-orphan")

class BrowserRunResult(Base):
    __tablename__ = "browser_run_results"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    scenario_id = Column(String(36), ForeignKey("browser_scenarios.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String(50), default="passed", index=True)  # passed, failed, error
    duration_ms = Column(Float, default=0.0)
    steps_executed = Column(Integer, default=0)
    total_steps = Column(Integer, default=0)
    step_logs_json = Column(Text, nullable=True)  # JSON array of per-step logs with durations & outcomes
    screenshot_path = Column(String(500), nullable=True)
    error_message = Column(Text, nullable=True)
    failed_step_index = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    scenario = relationship("BrowserScenario", back_populates="runs")
