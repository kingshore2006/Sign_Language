import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).resolve().parents[1] / "sign_language.db"

with sqlite3.connect(DB_PATH) as db:
    tables = db.execute(
        "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
    ).fetchall()
    admins = db.execute(
        "SELECT id, email, role, is_active FROM users WHERE role='ADMIN'"
    ).fetchall()

print("database:", DB_PATH)
print("tables:", [table[0] for table in tables])
print("admins:", admins)
