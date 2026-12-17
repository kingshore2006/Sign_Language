from fastapi import APIRouter, Depends
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_admin
from app.database import get_db
from app.models.prediction import Prediction
from app.models.user import User
from app.services.report_service import prediction_csv, prediction_pdf


router = APIRouter(prefix="/api/reports", tags=["reports"])


def _rows(db: Session, user_id: int | None = None) -> list[dict]:
    query = db.query(Prediction)
    if user_id is not None:
        query = query.filter(Prediction.user_id == user_id)
    rows = query.order_by(Prediction.created_at.desc()).all()
    return [{
        "id": row.id,
        "letter": row.predicted_letter,
        "confidence": row.confidence,
        "created_at": row.created_at.strftime("%Y-%m-%d %H:%M:%S"),
    } for row in rows]


@router.get("/history/csv")
def history_csv(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    content = prediction_csv(_rows(db, current_user.id))
    return Response(content=content, media_type="text/csv", headers={"Content-Disposition": "attachment; filename=prediction-history.csv"})


@router.get("/history/pdf")
def history_pdf(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    content = prediction_pdf("Prediction History", _rows(db, current_user.id))
    return Response(content=content, media_type="application/pdf", headers={"Content-Disposition": "attachment; filename=prediction-history.pdf"})


@router.get("/admin/csv")
def admin_csv(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    content = prediction_csv(_rows(db))
    return Response(content=content, media_type="text/csv", headers={"Content-Disposition": "attachment; filename=admin-predictions.csv"})


@router.get("/admin/pdf")
def admin_pdf(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    content = prediction_pdf("All Prediction Records", _rows(db))
    return Response(content=content, media_type="application/pdf", headers={"Content-Disposition": "attachment; filename=admin-predictions.pdf"})
