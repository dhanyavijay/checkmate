from contextlib import asynccontextmanager
import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.db.session import init_db, SyncSessionLocal
from app.services.sample_service import seed_sample_project
from app.models.project import Project
from app.api.v1.api import api_router

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("checkmate.main")

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing Checkmate AI database schema...")
    init_db()
    
    # Auto-seed sample demo project if database is fresh
    try:
        db = SyncSessionLocal()
        count = db.query(Project).count()
        if count == 0:
            logger.info("Seeding realistic Payment & Discount demo microservice...")
            seed_sample_project(db)
            logger.info("Demo microservice successfully seeded!")
        db.close()
    except Exception as e:
        logger.warning(f"Could not auto-seed demo project during startup: {e}")

    yield
    logger.info("Checkmate AI backend shutting down.")

app = FastAPI(
    title=settings.PROJECT_NAME,
    description="Autonomous QA Engineering Agent — Generative Intent, Deterministic Core",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.API_V1_STR)

@app.get("/")
def root():
    return {
        "product": "Checkmate AI",
        "tagline": "Every change deserves proof.",
        "category": "Autonomous QA Engineering Agent",
        "status": "operational",
        "version": "1.0.0",
        "docs_url": "/docs"
    }

@app.get("/health")
def health_check():
    return {"status": "healthy"}
