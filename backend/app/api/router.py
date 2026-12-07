"""Central API v1 router mounting all domain route collections."""

from fastapi import APIRouter

from app.api.v1 import (
    admin,
    assistant,
    auth,
    findings,
    github,
    health,
    investigations,
    keyboard,
    knowledge,
    manual_audits,
    passports,
    projects,
    regression,
    remediations,
    responsive,
    scans,
    screen_reader,
)

api_v1_router = APIRouter()

# Mount all domain routers
api_v1_router.include_router(health.router)
api_v1_router.include_router(auth.router)
api_v1_router.include_router(projects.router)
api_v1_router.include_router(scans.router)
api_v1_router.include_router(findings.router)
api_v1_router.include_router(knowledge.router)
api_v1_router.include_router(remediations.router)
api_v1_router.include_router(investigations.router)
api_v1_router.include_router(screen_reader.router)
api_v1_router.include_router(keyboard.router)
api_v1_router.include_router(regression.router)
api_v1_router.include_router(github.router)
api_v1_router.include_router(assistant.router)
api_v1_router.include_router(responsive.router)
api_v1_router.include_router(passports.router)
api_v1_router.include_router(manual_audits.router)
api_v1_router.include_router(admin.router)




