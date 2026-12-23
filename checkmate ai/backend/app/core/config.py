import os
from typing import List, Optional
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(case_sensitive=True, env_file=".env", extra="ignore")

    PROJECT_NAME: str = "Checkmate AI"
    API_V1_STR: str = "/api/v1"
    SECRET_KEY: str = os.getenv("SECRET_KEY", "checkmate-ai-super-secret-key-for-dev-2026")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    
    # Primary PostgreSQL URI (supports native local postgres, docker postgres, or fallback)
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        "postgresql://checkmate:checkmate_dev_secret@localhost:5432/checkmate"
    )
    # Async database URL for asyncpg
    ASYNC_DATABASE_URL: Optional[str] = os.getenv(
        "ASYNC_DATABASE_URL",
        "postgresql+asyncpg://checkmate:checkmate_dev_secret@localhost:5432/checkmate"
    )
    
    # Fallback SQLite path if PostgreSQL is inaccessible
    SQLITE_FALLBACK_URL: str = "sqlite:///./checkmate_fallback.db"
    ASYNC_SQLITE_FALLBACK_URL: str = "sqlite+aiosqlite:///./checkmate_fallback.db"
    
    # Upload and execution safety limits
    MAX_UPLOAD_SIZE_MB: int = 25
    MAX_EXTRACTED_SIZE_MB: int = 100
    MAX_FILE_COUNT: int = 500
    EXECUTION_TIMEOUT_SECONDS: int = 45
    MAX_OUTPUT_BYTES: int = 1024 * 1024 * 2  # 2MB

    # Execution Sandbox Settings (Docker vs Subprocess)
    EXECUTION_MODE: str = os.getenv("EXECUTION_MODE", "subprocess_sandbox")  # "docker" or "subprocess_sandbox"
    DOCKER_SANDBOX_IMAGE: str = os.getenv("DOCKER_SANDBOX_IMAGE", "python:3.12-slim")
    DOCKER_CPU_LIMIT: str = os.getenv("DOCKER_CPU_LIMIT", "1.0")
    DOCKER_MEMORY_LIMIT: str = os.getenv("DOCKER_MEMORY_LIMIT", "512m")
    DOCKER_PIDS_LIMIT: int = int(os.getenv("DOCKER_PIDS_LIMIT", "100"))
    
    # AI Engine settings
    OLLAMA_BASE_URL: str = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
    OLLAMA_MODEL: str = os.getenv("OLLAMA_MODEL", "qwen2.5-coder:7b")
    DEFAULT_AI_PROVIDER: str = os.getenv("AI_PROVIDER", "hybrid")  # "ollama", "deterministic", "hybrid"
    
    # CORS
    BACKEND_CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
        "*"
    ]

settings = Settings()
