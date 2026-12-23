from fastapi import APIRouter
from app.api.v1.endpoints import (
    projects,
    analysis,
    test_generation,
    execution,
    investigation,
    fixes,
    api_testing,
    browser_testing,
    quality,
    reports,
    system,
    mock_service,
)

api_router = APIRouter()
api_router.include_router(projects.router)
api_router.include_router(analysis.router)
api_router.include_router(test_generation.router)
api_router.include_router(execution.router)
api_router.include_router(investigation.router)
api_router.include_router(fixes.router)
api_router.include_router(api_testing.router)
api_router.include_router(browser_testing.router)
api_router.include_router(quality.router)
api_router.include_router(reports.router)
api_router.include_router(system.router)
api_router.include_router(mock_service.router)
