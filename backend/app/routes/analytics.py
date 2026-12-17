from collections import Counter
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.database import get_db
from app.models.prediction import Prediction
from app.models.user import User


router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("/summary")
def summary(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    rows = db.query(Prediction).filter(Prediction.user_id == current_user.id).all()
    if not rows:
        return {"total_predictions": 0, "recognized_signs": 0, "most_frequent_letter": None, "average_confidence": 0}
    letters = [row.predicted_letter for row in rows]
    return {
        "total_predictions": len(rows),
        "recognized_signs": len(set(letters)),
        "most_frequent_letter": Counter(letters).most_common(1)[0][0],
        "average_confidence": round(sum(row.confidence for row in rows) / len(rows), 4),
    }


@router.get("/daily")
def daily(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    cutoff = datetime.now() - timedelta(days=30)
    rows = db.query(Prediction.created_at).filter(
        Prediction.user_id == current_user.id,
        Prediction.created_at >= cutoff,
    ).all()
    counts = Counter(row.created_at.date().isoformat() for row in rows)
    return [{"date": date, "count": count} for date, count in sorted(counts.items())]


@router.get("/letters")
def letter_frequency(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    rows = db.query(Prediction.predicted_letter, func.count(Prediction.id)).filter(
        Prediction.user_id == current_user.id
    ).group_by(Prediction.predicted_letter).all()
    return [{"letter": letter, "count": count} for letter, count in rows]
