import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import settings
from app.core.security import hash_password
from app.database import Base, SessionLocal, engine
from app.models.activity import ActivityLog
from app.models.prediction import Prediction
from app.models.user import User


def seed_admin():
    if not settings.admin_email or not settings.admin_password:
        raise SystemExit("ADMIN_EMAIL and ADMIN_PASSWORD must be set in backend/.env")

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        email = settings.admin_email.strip().lower()
        existing = db.query(User).filter(User.email == email).first()
        if existing:
            print(f"Admin already exists: {email}")
            return

        admin = User(
            full_name="System Administrator",
            email=email,
            phone=None,
            password_hash=hash_password(settings.admin_password),
            role="ADMIN",
            is_active=True,
        )
        db.add(admin)
        db.flush()
        db.add(ActivityLog(user_id=admin.id, activity="Seeded administrator account"))
        db.commit()
        print(f"Admin created: {email}")
    finally:
        db.close()


if __name__ == "__main__":
    seed_admin()
