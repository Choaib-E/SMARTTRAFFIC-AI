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


def test_swagger_http_bearer_openapi_and_real_auth_matrix(monkeypatch):
    """Vérifie OpenAPI HTTP Bearer (sans OAuth2 form 422), login JSON 200/401, /auth/me et RBAC ADMIN/USER."""
    from backend.app.core.security import get_password_hash
    from backend.app.api import deps as deps_mod
    from backend.app.api.v1.routers import auth as auth_mod

    # 1. Schéma OpenAPI & Swagger UI
    docs_res = client.get("/docs")
    assert docs_res.status_code == 200

    openapi_res = client.get("/api/openapi.json")
    assert openapi_res.status_code == 200
    spec = openapi_res.json()

    sec_schemes = spec.get("components", {}).get("securitySchemes", {})
    assert "BearerAuth" in sec_schemes
    assert sec_schemes["BearerAuth"]["type"] == "http"
    assert sec_schemes["BearerAuth"]["scheme"] == "bearer"
    assert sec_schemes["BearerAuth"]["bearerFormat"] == "JWT"
    assert all(v.get("type") != "oauth2" for v in sec_schemes.values())

    login_schema = spec["paths"]["/api/auth/login"]["post"]
    assert "application/json" in login_schema["requestBody"]["content"]
    assert "application/x-www-form-urlencoded" not in login_schema["requestBody"]["content"]

    assert {"BearerAuth": []} in spec["paths"]["/api/auth/me"]["get"].get("security", [])
    assert {"BearerAuth": []} in spec["paths"]["/api/admin/health"]["get"].get("security", [])

    # 2. Flux complet avec base simulée en mémoire (Argon2id + JWT réels)
    users_store = {
        "sec_a76c577e@smarttraffic.ma": {
            "_id": "admin-id-1",
            "email": "sec_a76c577e@smarttraffic.ma",
            "full_name": "Sec Audit",
            "hashed_password": get_password_hash("AdminSecret#2026!"),
            "role": "ADMIN",
            "is_active": True,
        },
        "citizen_std@smarttraffic.ma": {
            "_id": "user-id-2",
            "email": "citizen_std@smarttraffic.ma",
            "full_name": "Citoyen Standard",
            "hashed_password": get_password_hash("CitizenSecret#2026!"),
            "role": "USER",
            "is_active": True,
        },
    }

    class FakeUsersCol:
        async def find_one(self, query):
            return dict(users_store[query["email"]]) if query.get("email") in users_store else None

    class StrictPyMongoDatabaseLike:
        """Reproduit le comportement PyMongo/Motor : bool(db) lève NotImplementedError."""

        def __init__(self, cols):
            self._cols = cols

        def __bool__(self):
            raise NotImplementedError(
                "Database objects do not implement truth value testing or bool(). "
                "Please compare with None instead: database is not None."
            )

        def __getitem__(self, name):
            return self._cols[name]

    fake_db = StrictPyMongoDatabaseLike({"users": FakeUsersCol()})

    async def fake_ensure():
        return fake_db

    monkeypatch.setattr(deps_mod, "ensure_mongo_connected", fake_ensure)
    monkeypatch.setattr(deps_mod, "get_database", lambda: fake_db)
    app.dependency_overrides[auth_mod.get_database_dep] = lambda: fake_db

    try:
        # Mauvais mot de passe -> 401
        bad_res = client.post(
            "/api/auth/login",
            json={"email": "sec_a76c577e@smarttraffic.ma", "password": "WrongPassword123!"},
        )
        assert bad_res.status_code == 401

        # Login JSON ADMIN -> 200 + JWT
        ok_admin = client.post(
            "/api/auth/login",
            json={"email": "sec_a76c577e@smarttraffic.ma", "password": "AdminSecret#2026!"},
        )
        assert ok_admin.status_code == 200
        admin_token = ok_admin.json()["access_token"]

        # /api/auth/me avec Bearer JWT (tel qu'envoyé par Swagger Authorize) -> 200
        me_res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {admin_token}"})
        assert me_res.status_code == 200
        assert me_res.json()["email"] == "sec_a76c577e@smarttraffic.ma"
        assert me_res.json()["role"] == "ADMIN"

        # /api/admin/health avec compte ADMIN -> 200
        admin_health = client.get("/api/admin/health", headers={"Authorization": f"Bearer {admin_token}"})
        assert admin_health.status_code == 200

        # Login USER -> 200, puis accès /api/admin/health -> 403
        ok_user = client.post(
            "/api/auth/login",
            json={"email": "citizen_std@smarttraffic.ma", "password": "CitizenSecret#2026!"},
        )
        assert ok_user.status_code == 200
        user_token = ok_user.json()["access_token"]
        assert client.get("/api/admin/health", headers={"Authorization": f"Bearer {user_token}"}).status_code == 403
    finally:
        app.dependency_overrides.pop(auth_mod.get_database_dep, None)


def test_pymongo_database_and_client_never_use_bool_truthiness(monkeypatch):
    """Vérifie qu'aucun module DB/Auth/Analytics ne fait `or` ou `if client` sur PyMongo/Motor."""
    from backend.app.database import mongodb as mongo_mod
    from backend.app.services import analytics_service as analytics_mod

    class StrictCursor:
        def __init__(self, docs):
            self._docs = docs

        def sort(self, *_args, **_kwargs):
            return self

        async def to_list(self, length=100):
            return list(self._docs[:length])

    class StrictCollection:
        def __init__(self, docs):
            self._docs = docs

        def __bool__(self):
            raise NotImplementedError("Collection objects do not implement truth value testing or bool().")

        def find(self, *_args, **_kwargs):
            return StrictCursor(self._docs)

    class StrictDB:
        def __init__(self, cols):
            self._cols = cols

        def __bool__(self):
            raise NotImplementedError("Database objects do not implement truth value testing or bool().")

        def __getitem__(self, name):
            return self._cols[name]

    class StrictClient:
        def __init__(self):
            self.closed = False

        def __bool__(self):
            raise NotImplementedError("MongoClient objects do not implement truth value testing or bool().")

        def close(self):
            self.closed = True

    strict_db = StrictDB(
        {
            "analytics_communes_kpi": StrictCollection(
                [{"commune": "Anfa", "overall_avg_tti": 1.4, "hourly_profiles": [{"hour": 8}]}]
            ),
            "analytics_city_hourly": StrictCollection(
                [{"hour": 8, "city_avg_speed_kmh": 31.5, "city_avg_tti": 1.35, "congestion_ratio": 0.25}]
            ),
        }
    )

    async def fake_ensure():
        return strict_db

    monkeypatch.setattr(analytics_mod, "ensure_mongo_connected", fake_ensure)
    monkeypatch.setattr(analytics_mod, "get_database", lambda: strict_db)

    svc = analytics_mod.AnalyticsService()
    communes = asyncio.run(svc.get_all_communes_kpi())
    assert len(communes) == 1 and communes[0]["commune"] == "Anfa"

    barometer = asyncio.run(svc.get_city_hourly_barometer())
    assert len(barometer) == 1 and barometer[0]["hour"] == 8

    strict_client = StrictClient()
    monkeypatch.setattr(mongo_mod.db_context, "client", strict_client)
    monkeypatch.setattr(mongo_mod.db_context, "db", strict_db)
    asyncio.run(mongo_mod.close_mongo_connection())
    assert strict_client.closed is True
    assert mongo_mod.db_context.client is None
    assert mongo_mod.db_context.db is None


def test_auth_me_and_admin_health_consistency_matrix(monkeypatch):
    """Vérifie la cohérence /api/auth/me et /api/admin/health pour token absent, invalide, expiré, USER et ADMIN."""
    from datetime import timedelta
    from backend.app.core.security import create_access_token, get_password_hash
    from backend.app.api import deps as deps_mod

    users_store = {
        "admin_matrix@smarttraffic.ma": {
            "_id": "adm-1",
            "email": "admin_matrix@smarttraffic.ma",
            "full_name": "Admin Matrix",
            "hashed_password": get_password_hash("AdminMatrix#2026!"),
            "role": "ADMIN",
            "is_active": True,
        },
        "user_matrix@smarttraffic.ma": {
            "_id": "usr-2",
            "email": "user_matrix@smarttraffic.ma",
            "full_name": "User Matrix",
            "hashed_password": get_password_hash("UserMatrix#2026!"),
            "role": "USER",
            "is_active": True,
        },
    }

    class MatrixUsersCol:
        async def find_one(self, query):
            return dict(users_store[query["email"]]) if query.get("email") in users_store else None

    class MatrixDB:
        def __bool__(self):
            raise NotImplementedError("Database objects do not implement truth value testing or bool().")

        def __getitem__(self, name):
            assert name == "users"
            return MatrixUsersCol()

    fake_db = MatrixDB()

    async def fake_ensure():
        return fake_db

    monkeypatch.setattr(deps_mod, "ensure_mongo_connected", fake_ensure)
    monkeypatch.setattr(deps_mod, "get_database", lambda: fake_db)

    # 1. Token absent -> HTTP 401 cohérent sur /api/auth/me et /api/admin/health
    me_no_tok = client.get("/api/auth/me")
    adm_no_tok = client.get("/api/admin/health")
    assert me_no_tok.status_code == 401
    assert adm_no_tok.status_code == 401
    assert me_no_tok.json()["detail"] == adm_no_tok.json()["detail"]

    # 2. Token invalide -> HTTP 401 cohérent
    bad_headers = {"Authorization": "Bearer invalid.jwt.signature"}
    assert client.get("/api/auth/me", headers=bad_headers).status_code == 401
    assert client.get("/api/admin/health", headers=bad_headers).status_code == 401

    # 3. Token expiré -> HTTP 401 cohérent
    expired_tok = create_access_token("admin_matrix@smarttraffic.ma", expires_delta=timedelta(minutes=-5))
    exp_headers = {"Authorization": f"Bearer {expired_tok}"}
    assert client.get("/api/auth/me", headers=exp_headers).status_code == 401
    assert client.get("/api/admin/health", headers=exp_headers).status_code == 401

    # 4. USER valide -> /api/auth/me HTTP 200 mais /api/admin/health HTTP 403
    user_tok = create_access_token("user_matrix@smarttraffic.ma")
    user_headers = {"Authorization": f"Bearer {user_tok}"}
    me_user = client.get("/api/auth/me", headers=user_headers)
    assert me_user.status_code == 200 and me_user.json()["role"] == "USER"
    assert client.get("/api/admin/health", headers=user_headers).status_code == 403

    # 5. ADMIN valide -> /api/auth/me HTTP 200 et /api/admin/health HTTP 200
    admin_tok = create_access_token("admin_matrix@smarttraffic.ma")
    admin_headers = {"Authorization": f"Bearer {admin_tok}"}
    me_admin = client.get("/api/auth/me", headers=admin_headers)
    adm_admin = client.get("/api/admin/health", headers=admin_headers)
    assert me_admin.status_code == 200 and me_admin.json()["role"] == "ADMIN"
    assert adm_admin.status_code == 200 and adm_admin.json()["status"] == "HEALTHY"
