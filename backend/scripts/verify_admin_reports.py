import json
import urllib.request
from pathlib import Path

BASE = "http://127.0.0.1:8000"
BACKEND = Path(__file__).resolve().parents[1]

with (BACKEND / ".env").open("r", encoding="utf-8") as env_file:
    env = {}
    for line in env_file:
        if "=" in line and not line.lstrip().startswith("#"):
            key, value = line.strip().split("=", 1)
            env[key] = value

payload = json.dumps({"email": env["ADMIN_EMAIL"], "password": env["ADMIN_PASSWORD"]}).encode()
request = urllib.request.Request(BASE + "/api/auth/login", data=payload, headers={"Content-Type": "application/json"}, method="POST")
with urllib.request.urlopen(request) as response:
    token = json.loads(response.read())["access_token"]

reports_dir = BACKEND.parent / "reports"
for endpoint, name in (
    ("/api/reports/admin/csv", "admin-all.csv"),
    ("/api/reports/admin/pdf", "admin-all.pdf"),
):
    req = urllib.request.Request(BASE + endpoint, headers={"Authorization": "Bearer " + token})
    with urllib.request.urlopen(req) as response:
        content = response.read()
    destination = reports_dir / name
    destination.write_bytes(content)
    print(name, len(content), content[:4])
