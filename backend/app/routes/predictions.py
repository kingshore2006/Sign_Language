import os
import time
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dependencies import get_current_user
from app.database import get_db
from app.models.activity import ActivityLog
from app.models.prediction import Prediction
from app.models.user import User
from app.services.monitor_event_bus import monitor_event_bus
from app.services.model_service import ModelService


router = APIRouter(prefix="/api", tags=["predictions"])
model_service = ModelService()
UPLOAD_DIR = settings.upload_dir
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


@router.post("/predict")
async def predict(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    monitor_header: str | None = Header(default=None, alias="X-Recognition-Monitor"),
):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Only image files are allowed")

    try:
        monitor_enabled = monitor_header == "true"
        monitor_events = []

        def emit_monitor_event(event_type: str, message: str, **details):
            if monitor_enabled:
                event = monitor_event_bus.publish({
                    "type": event_type,
                    "message": message,
                    **details,
                })
                monitor_events.append(event)

        frame_started = time.perf_counter()
        emit_monitor_event("frame", "FRAME received", stage="input")
        contents = await file.read()
        inference_started = time.perf_counter()
        result = model_service.predict_image_bytes(contents)
        if result.get("landmarks"):
            emit_monitor_event(
                "stage",
                f'LANDMARKS detected (21 keypoints · {result.get("handedness", "Hand")})',
                stage="landmarks",
                state="active",
            )
        else:
            emit_monitor_event(
                "stage",
                "LANDMARKS unavailable (static CNN)",
                stage="landmarks",
                state="unavailable",
            )
        emit_monitor_event("stage", f'CLASSIFIER {result.get("engine", "done")}', stage="classifier")
        inference_ms = round((time.perf_counter() - inference_started) * 1000, 2)
        emit_monitor_event(
            "prediction",
            f'PREDICT "{result["predicted_letter"]}" conf={result["confidence"]:.3f}',
            stage="classifier",
            letter=result["predicted_letter"],
            confidence=result["confidence"],
            duration_ms=inference_ms,
        )
        if result["low_confidence"]:
            emit_monitor_event(
                "low_confidence",
                "LOW CONF",
                stage="classifier",
                letter=result["predicted_letter"],
                confidence=result["confidence"],
            )

        if result["predicted_letter"] in {"J", "Z"}:
            raise HTTPException(status_code=400, detail="J and Z require motion and are not supported by this static image model.")

        extension = os.path.splitext(file.filename or "prediction")[1].lower() or ".png"
        filename = f"{uuid.uuid4().hex}{extension}"
        (UPLOAD_DIR / filename).write_bytes(contents)

        record = Prediction(
            user_id=current_user.id,
            predicted_letter=result["predicted_letter"],
            confidence=result["confidence"],
            image_filename=filename,
        )
        db.add(record)
        db.flush()
        db.add(ActivityLog(user_id=current_user.id, activity=f"Predicted letter {result['predicted_letter']}"))
        db.commit()
        db.refresh(record)
        emit_monitor_event(
            "stored",
            f'RECORD saved id={record.id} total_ms={((time.perf_counter() - frame_started) * 1000):.1f}',
            stage="storage",
            prediction_id=record.id,
        )

        response = {
            **result,
            "id": record.id,
            "created_at": record.created_at.isoformat(),
        }
        if monitor_enabled:
            response["monitor_events"] = monitor_events
        return response
    except HTTPException:
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Prediction failed: {exc}") from exc


@router.post("/predict/frame")
async def predict_live_frame(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    """Low-latency inference for live continuous camera sentence streaming without disk/DB persistence."""
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Only image files are allowed")
    contents = await file.read()
    try:
        return model_service.predict_image_bytes(contents, fast_decode=True)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Live frame recognition failed: {exc}") from exc


@router.post("/predict/video")
async def predict_video(
    file: UploadFile = File(...),
    min_confidence: float = Form(default=0.55),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Analyze an uploaded or recorded sign-language video and assemble a complete sentence."""
    content_type = (file.content_type or "").lower()
    filename = file.filename or "sign.mp4"
    ext = os.path.splitext(filename)[1].lower()
    if not content_type.startswith("video/") and ext not in {".mp4", ".webm", ".mov", ".avi", ".mkv"}:
        raise HTTPException(status_code=400, detail="Upload a video file (MP4, WebM, MOV, or AVI)")

    contents = await file.read()
    try:
        result = model_service.predict_video_bytes(
            contents,
            filename=filename,
            min_confidence=max(0.35, min(0.95, float(min_confidence))),
        )
        if result["sentence"]:
            db.add(ActivityLog(user_id=current_user.id, activity=f"Recognized video sentence: {result['sentence']}"))
            db.commit()
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Video recognition failed: {exc}") from exc


@router.post("/predict/sequence")
async def predict_sequence(
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Analyze an ordered sequence of hand-sign images and combine them into a word/sentence."""
    if not files:
        raise HTTPException(status_code=400, detail="Upload at least one image")
    items = []
    for upload in files[:32]:
        if not upload.content_type or not upload.content_type.startswith("image/"):
            raise HTTPException(status_code=400, detail=f"Unsupported file type: {upload.filename}")
        items.append((upload.filename or "sign.jpg", await upload.read()))

    try:
        result = model_service.predict_sequence_bytes(items)
        if result["sentence"]:
            db.add(ActivityLog(user_id=current_user.id, activity=f"Recognized image sequence: {result['sentence']}"))
            db.commit()
        return result
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Sequence recognition failed: {exc}") from exc


@router.get("/predictions")
def get_predictions(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    rows = db.query(Prediction).filter(Prediction.user_id == current_user.id).order_by(Prediction.created_at.desc()).all()
    return [
        {
            "id": row.id,
            "predicted_letter": row.predicted_letter,
            "confidence": row.confidence,
            "image_filename": row.image_filename,
            "created_at": row.created_at,
        }
        for row in rows
    ]


@router.get("/predictions/{prediction_id}")
def get_prediction(prediction_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    row = db.query(Prediction).filter(Prediction.id == prediction_id, Prediction.user_id == current_user.id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Prediction not found")
    return {
        "id": row.id,
        "predicted_letter": row.predicted_letter,
        "confidence": row.confidence,
        "image_filename": row.image_filename,
        "created_at": row.created_at,
    }


@router.delete("/predictions/{prediction_id}")
def delete_prediction(prediction_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    row = db.query(Prediction).filter(Prediction.id == prediction_id, Prediction.user_id == current_user.id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Prediction not found")
    if row.image_filename:
        image_path = UPLOAD_DIR / row.image_filename
        if image_path.exists():
            image_path.unlink()
    db.delete(row)
    db.add(ActivityLog(user_id=current_user.id, activity="Deleted prediction"))
    db.commit()
    return {"detail": "Prediction deleted"}
