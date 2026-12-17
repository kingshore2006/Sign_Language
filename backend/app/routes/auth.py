import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dependencies import get_current_user
from app.core.security import create_access_token, hash_password, verify_password
from app.database import get_db
from app.models.activity import ActivityLog
from app.models.user import User
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse, UserResponse


router = APIRouter(prefix="/api/auth", tags=["auth"])


class GoogleLoginRequest(BaseModel):
    credential: str


class GoogleDemoRequest(BaseModel):
    full_name: str
    email: EmailStr


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == str(payload.email).lower()).first():
        raise HTTPException(status_code=409, detail="Email is already registered")
    user = User(
        full_name=payload.full_name.strip(),
        email=str(payload.email).lower(),
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        role="USER",
        is_active=True,
    )
    db.add(user)
    db.flush()
    db.add(ActivityLog(user_id=user.id, activity="Created account"))
    db.commit()
    db.refresh(user)
    return user


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == str(payload.email).lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is inactive")
    db.add(ActivityLog(user_id=user.id, activity="Signed in"))
    db.commit()
    return TokenResponse(access_token=create_access_token(str(user.id), user.role), user=user)


@router.post("/google/demo", response_model=TokenResponse)
def google_demo_login(payload: GoogleDemoRequest, db: Session = Depends(get_db)):
    if settings.google_client_id:
        raise HTTPException(status_code=400, detail="Use the configured Google sign-in flow")

    email = str(payload.email).lower()
    user = db.query(User).filter(User.email == email).first()
    if not user:
        user = User(
            full_name=payload.full_name.strip(),
            email=email,
            phone=None,
            password_hash=hash_password(secrets.token_urlsafe(32)),
            role="USER",
            is_active=True,
        )
        db.add(user)
        db.flush()
        db.add(ActivityLog(user_id=user.id, activity="Created account with Google demo"))
    else:
        if not user.is_active:
            raise HTTPException(status_code=403, detail="Account is inactive")
        db.add(ActivityLog(user_id=user.id, activity="Signed in with Google demo"))

    db.commit()
    db.refresh(user)
    return TokenResponse(access_token=create_access_token(str(user.id), user.role), user=user)


@router.post("/google", response_model=TokenResponse)
def google_login(payload: GoogleLoginRequest, db: Session = Depends(get_db)):
    if not settings.google_client_id:
        raise HTTPException(status_code=503, detail="Google sign-in is not configured")
    try:
        claims = id_token.verify_oauth2_token(payload.credential, google_requests.Request(), settings.google_client_id)
    except ValueError:
        raise HTTPException(status_code=401, detail="Invalid Google credential")

    email = str(claims.get("email", "")).lower()
    if not email or not claims.get("email_verified"):
        raise HTTPException(status_code=401, detail="A verified Google email is required")

    user = db.query(User).filter(User.email == email).first()
    if not user:
        user = User(
            full_name=str(claims.get("name") or email.split("@")[0]),
            email=email,
            phone=None,
            password_hash=hash_password(secrets.token_urlsafe(32)),
            role="USER",
            is_active=True,
        )
        db.add(user)
        db.flush()
        db.add(ActivityLog(user_id=user.id, activity="Created account with Google"))
    else:
        if not user.is_active:
            raise HTTPException(status_code=403, detail="Account is inactive")
        db.add(ActivityLog(user_id=user.id, activity="Signed in with Google"))

    db.commit()
    db.refresh(user)
    return TokenResponse(access_token=create_access_token(str(user.id), user.role), user=user)


@router.get("/me", response_model=UserResponse)
def me(current_user: User = Depends(get_current_user)):
    return current_user


@router.post("/logout")
def logout(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.add(ActivityLog(user_id=current_user.id, activity="Signed out"))
    db.commit()
    return {"detail": "Logged out"}
