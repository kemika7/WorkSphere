from fastapi import APIRouter

from app.integrations.github import github
from app.integrations.google import google

router = APIRouter(prefix="/integrations", tags=["integrations"])


@router.get("/status")
async def status() -> dict:
    return {
        "github": {"configured": github.configured},
        "google": {"configured": google.configured},
    }
