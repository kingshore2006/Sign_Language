import json
import random
import sqlite3
import urllib.error
import urllib.request
from pathlib import Path

from PIL import Image

BASE = "http://127.0.0.1:8000"
BACKEND = Path(__file__).resolve().parents[1]
DB = BACKEND / "sign_language.db"


def request(path, method="GET", headers=None, body=None):
    req = urllib.request.Request(BASE + path, data=body, headers=headers or {}, method=method)
    with urllib.request.urlopen(req, timeout=60) as response:
        return response.status, response.headers, response.read()


def post_json(path, payload):
    _, _, data = request(path, "POST", {"Content-Type": "application/json"}, json.dumps(payload).encode())
    return json.loads(data)


def post_image(path, token, image_path):
    boundary = "----SignSpeakAcceptanceBoundary"
    image_bytes = Path(image_path).read_bytes()
    content_type = "image/jpeg"
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{Path(image_path).name}"\r\n'
        f"Content-Type: {content_type}\r\n\r\n"
    ).encode() + image_bytes + f"\r\n--{boundary}--\r\n".encode()
    _, _, data = request(path, "POST", {
        "Authorization": "Bearer " + token,
        "Content-Type": "multipart/form-data; boundary=" + boundary,
    }, body)
    return json.loads(data)


def download(path, token, destination):
    _, _, data = request(path, "GET", {"Authorization": "Bearer " + token})
    Path(destination).write_bytes(data)
    return len(data)


print("Testing backend health...")
_, _, health = request("/api/health")
print(json.loads(health))

email = f"acceptance_{random.randint(100000, 999999)}@example.com"
post_json("/api/auth/register", {
    "full_name": "Acceptance User",
    "email": email,
    "phone": "1234567890",
    "password": "SecurePass123",
})
login = post_json("/api/auth/login", {"email": email, "password": "SecurePass123"})
token = login["access_token"]

me_request = urllib.request.Request(BASE + "/api/auth/me", headers={"Authorization": "Bearer " + token})
with urllib.request.urlopen(me_request) as response:
    me = json.loads(response.read())
print("registered_role:", me["role"])

admin_request = urllib.request.Request(BASE + "/api/admin/dashboard", headers={"Authorization": "Bearer " + token})
try:
    urllib.request.urlopen(admin_request)
except urllib.error.HTTPError as exc:
    print("user_admin_status:", exc.code)

synthetic = BACKEND / "scripts" / "acceptance_28x28.jpg"
A_CARD = BACKEND.parent / "frontend" / "public" / "images" / "letter-cards" / "A.jpg"
Image.open(A_CARD).convert("L").resize((28, 28)).save(synthetic, "JPEG")

prediction = post_image("/api/predict", token, synthetic)
print("prediction:", prediction)

_, _, history = request("/api/predictions", "GET", {"Authorization": "Bearer " + token})
history_rows = json.loads(history)
print("history_count:", len(history_rows))

_, _, summary = request("/api/analytics/summary", "GET", {"Authorization": "Bearer " + token})
summary_data = json.loads(summary)
print("analytics_summary:", summary_data)

reports_dir = BACKEND.parent / "reports"
reports_dir.mkdir(parents=True, exist_ok=True)
csv_size = download("/api/reports/history/csv", token, reports_dir / "acceptance-history.csv")
pdf_size = download("/api/reports/history/pdf", token, reports_dir / "acceptance-history.pdf")
print("history_csv_bytes:", csv_size)
print("history_pdf_bytes:", pdf_size)

with sqlite3.connect(DB) as db:
    user_id = db.execute("SELECT id FROM users WHERE email=?", (email,)).fetchone()[0]
    database_count = db.execute("SELECT COUNT(*) FROM predictions WHERE user_id=?", (user_id,)).fetchone()[0]
print("database_count:", database_count)
print("acceptance_predicted_letter:", prediction["predicted_letter"])
