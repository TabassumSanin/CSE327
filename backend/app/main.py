from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.auth.router import router as auth_router
from app.config import settings

app = FastAPI(
    title="Smart Food Waste Exchange API",
    description="Backend API foundation for the Smart Food Waste Exchange Platform.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Custom Google OAuth sign-in. Mounting it does not enable it: the endpoints
# return 503 until GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and SESSION_SECRET
# are all present. Nothing here has been run against Google.
app.include_router(auth_router)


@app.get("/health")
def health_check():
    return {"status": "ok"}
