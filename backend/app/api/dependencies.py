from fastapi import HTTPException, Request

from app.core.settings import settings


def require_frontend_origin(request: Request) -> None:
    origin = request.headers.get("origin")
    if origin and origin != settings.frontend_origin:
        raise HTTPException(status_code=403, detail="Origin is not allowed.")
