from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.dependencies import require_admin
from app.database import get_db
from app.models.activity import ActivityLog
from app.models.prediction import Prediction
from app.models.user import User


router = APIRouter(prefix="/api/admin", tags=["admin"])


class StatusUpdate(BaseModel):
    is_active: bool


SUPPORTED_CLASSES = ["A","B","C","D","E","F","G","H","I","K","L","M","N","O","P","Q","R","S","T","U","V","W","X","Y"]


@router.get("/dashboard")
def dashboard(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    return {
        "total_users": db.query(func.count(User.id)).scalar() or 0,
        "active_users": db.query(func.count(User.id)).filter(User.is_active.is_(True)).scalar() or 0,
        "total_predictions": db.query(func.count(Prediction.id)).scalar() or 0,
        "recent_activity": db.query(ActivityLog).order_by(ActivityLog.created_at.desc()).limit(10).count(),
    }


@router.get("/users")
def users(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    rows = db.query(User).order_by(User.created_at.desc()).all()
    return [{
        "id": row.id,
        "full_name": row.full_name,
        "email": row.email,
        "phone": row.phone,
        "role": row.role,
        "is_active": row.is_active,
        "created_at": row.created_at,
    } for row in rows]


@router.get("/predictions")
def predictions(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    rows = db.query(Prediction).order_by(Prediction.created_at.desc()).all()
    return [{
        "id": row.id,
        "user_id": row.user_id,
        "predicted_letter": row.predicted_letter,
        "confidence": row.confidence,
        "created_at": row.created_at,
    } for row in rows]


@router.put("/users/{user_id}/status")
def update_status(user_id: int, payload: StatusUpdate, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.is_active = payload.is_active
    db.add(ActivityLog(user_id=admin.id, activity=f"Changed account status for user {user_id}"))
    db.commit()
    db.refresh(user)
    return {"id": user.id, "is_active": user.is_active}


@router.get("/model-status")
def model_status(admin: User = Depends(require_admin)):
    return {
        "model_type": "Keras Sequential CNN",
        "input_shape": [None, 28, 28, 1],
        "output_shape": [None, 24],
        "supported_classes": SUPPORTED_CLASSES,
        "status": "loaded",
    }
