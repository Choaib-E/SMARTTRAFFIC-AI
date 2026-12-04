import sys
from pathlib import Path
import asyncio
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.app.main import app
from backend.app.api.deps import get_current_admin

client = TestClient(app)


def _get_standard_user_token() -> str:
    creds = {
        "email": "user_authz_test@smarttraffic.ma",
        "password": "UserPassword2026!",
        "full_name": "Standard User"
    }
    res = client.post("/api/auth/register", json=creds)
    if res.status_code == 201:
        assert res.json()["user"]["role"] == "USER"
        return res.json()["access_token"]
    login_res = client.post(
        "/api/auth/login",
        json={"email": creds["email"], "password": creds["password"]},
    )
    assert login_res.status_code == 200
    assert login_res.json()["user"]["role"] == "USER"
    return login_res.json()["access_token"]


def test_role_guard_dependency_rejects_user_and_accepts_admin():
    with pytest.raises(HTTPException) as exc:
        asyncio.run(get_current_admin({"email": "user@smarttraffic.ma", "role": "USER"}))
    assert exc.value.status_code == 403

    admin = asyncio.run(get_current_admin({"email": "admin@smarttraffic.ma", "role": "ADMIN"}))
    assert admin["role"] == "ADMIN"


def test_protected_routes_deny_anonymous_and_standard_user():
    user_token = _get_standard_user_token()
    user_headers = {"Authorization": f"Bearer {user_token}"}

    # 1. /api/admin/* endpoints
    for path in ["/api/admin/health", "/api/admin/system-status", "/api/admin/bigdata-telemetry"]:
        assert client.get(path).status_code == 401
        assert client.get(path, headers=user_headers).status_code == 403

    # 2. Incident workflow mutation
    wf_payload = {"status": "VERIFIED", "assigned_to": "Brigade Tramway"}
    assert client.patch("/api/traffic/reports/rep-1/workflow", json=wf_payload).status_code == 401
    assert client.patch("/api/traffic/reports/rep-1/workflow", json=wf_payload, headers=user_headers).status_code == 403

    # 3. /api/smart-city/data-* admin mutations & forced quality refresh
    assert client.post("/api/smart-city/data-verify").status_code == 401
    assert client.post("/api/smart-city/data-verify", headers=user_headers).status_code == 403

    assert client.post("/api/smart-city/data-download/waze_casablanca").status_code == 401
    assert client.post("/api/smart-city/data-download/waze_casablanca", headers=user_headers).status_code == 403

    assert client.get("/api/smart-city/data-quality?refresh=true").status_code == 401
    assert client.get("/api/smart-city/data-quality?refresh=true", headers=user_headers).status_code == 403


def test_protected_routes_allow_admin_and_preserve_user_flows():
    user_token = _get_standard_user_token()
    user_headers = {"Authorization": f"Bearer {user_token}"}

    # Normal user flows remain accessible
    assert client.get("/api/health").status_code == 200
    assert client.get("/api/smart-city/data-catalog").status_code == 200
    assert client.get("/api/smart-city/data-quality").status_code == 200
    assert client.post(
        "/api/smart-city/assistant-query",
        json={"question": "Quelles sont les communes les plus congestionnées ?"},
    ).status_code == 200

    # User favorites require USER JWT (401 without, 200 with USER)
    assert client.get("/api/routes/favorites").status_code == 401
    assert client.get("/api/routes/favorites", headers=user_headers).status_code == 200

    # Create a citizen report as public user
    rep_res = client.post(
        "/api/traffic/reports",
        json={
            "report_type": "HAZARD",
            "severity": "MEDIUM",
            "latitude": 33.5750,
            "longitude": -7.6050,
            "road_name": "Boulevard Mohammed VI",
            "description": "Test authZ workflow incident",
        },
    )
    assert rep_res.status_code == 201
    rep_id = rep_res.json()["id"]

    # Admin authorized flow succeeds across protected endpoints
    app.dependency_overrides[get_current_admin] = lambda: {"email": "ops-admin@smarttraffic.ma", "role": "ADMIN"}
    try:
        assert client.get("/api/admin/health").status_code == 200
        assert client.get("/api/admin/system-status").status_code == 200
        assert client.get("/api/admin/bigdata-telemetry").status_code == 200
        assert client.post("/api/smart-city/data-verify").status_code == 200
        assert client.get("/api/smart-city/data-quality?refresh=true").status_code == 200

        wf_res = client.patch(
            f"/api/traffic/reports/{rep_id}/workflow",
            json={"status": "RESOLVED", "assigned_to": "Voirie Casablanca"},
        )
        assert wf_res.status_code == 200
        assert wf_res.json()["status"] == "RESOLVED"
        assert wf_res.json()["verified_by"] == "ops-admin@smarttraffic.ma"
    finally:
        app.dependency_overrides.clear()
