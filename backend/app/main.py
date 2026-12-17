from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.database import Base, engine
from app.models import activity, prediction, user
from app.routes import admin, analytics, auth, predictions, profile, reports


Base.metadata.create_all(bind=engine)

app = FastAPI(title="AI-Based Sign Language Recognition and Communication System", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(predictions.router)
app.include_router(analytics.router)
app.include_router(profile.router)
app.include_router(reports.router)
app.include_router(admin.router)


@app.get("/api/health")
def health():
    return {"status": "ok", "model": "loaded"}
