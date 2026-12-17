from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.security import hash_password, verify_password
from app.database import get_db
from app.models.activity import ActivityLog
from app.models.user import User
from app.schemas.auth import UserResponse
from app.schemas.profile import PasswordUpdate, ProfileUpdate


router = APIRouter(prefix="/api/profile", tags=["profile"])


@router.get("", response_model=UserResponse)
def get_profile(current_user: User = Depends(get_current_user)):
    return current_user


@router.put("", response_model=UserResponse)
def update_profile(payload: ProfileUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    current_user.full_name = payload.full_name.strip()
    current_user.phone = payload.phone
    db.add(ActivityLog(user_id=current_user.id, activity="Updated profile"))
    db.commit()
    db.refresh(current_user)
    return current_user


@router.put("/password")
def update_password(payload: PasswordUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    current_user.password_hash = hash_password(payload.new_password)
    db.add(ActivityLog(user_id=current_user.id, activity="Changed password"))
    db.commit()
    return {"detail": "Password updated"}
