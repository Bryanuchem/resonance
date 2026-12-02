from fastapi import FastAPI
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.api import router

app = FastAPI(title="Resonance")
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])
app.include_router(router)
