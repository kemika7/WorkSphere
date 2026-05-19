from fastapi import APIRouter

from app.integrations.github import github

router = APIRouter(prefix="/integrations", tags=["integrations"])


@router.get("/status")
async def status() -> dict:
    return {
        "github": {"configured": github.configured},
    }
