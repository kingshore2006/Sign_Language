import json
import random
import urllib.error
import urllib.request

base = "http://127.0.0.1:8003"
email = f"phase2_{random.randint(100000, 999999)}@example.com"


def post(path, payload):
    request = urllib.request.Request(
        base + path,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    return json.loads(urllib.request.urlopen(request).read())


post("/api/auth/register", {
    "full_name": "Phase Two User",
    "email": email,
    "phone": "1234567890",
    "password": "SecurePass123",
})
login = post("/api/auth/login", {"email": email, "password": "SecurePass123"})
token = login["access_token"]

me_request = urllib.request.Request(base + "/api/auth/me", headers={"Authorization": "Bearer " + token})
me = json.loads(urllib.request.urlopen(me_request).read())

admin_request = urllib.request.Request(base + "/api/admin/dashboard", headers={"Authorization": "Bearer " + token})
admin_status = "unexpected"
try:
    urllib.request.urlopen(admin_request)
except urllib.error.HTTPError as exc:
    admin_status = str(exc.code)

print("role=" + me["role"])
print("admin_status=" + admin_status)
