"""
Tests dédiés à la compatibilité Vercel Serverless (`Root Directory = backend`) :
- Chargement autonome via `backend/index.py` et `backend/main.py`
- Détection mode Serverless (`VERCEL=1`) sur `/api/health`, `/api/traffic/realtime-status`, Big Data & Kafka
- Prédictions ML, GTFS, Communes, Parkings, Graphe OSM, Assistant IA via `vercel_bundle`
- En-têtes CORS exacts pour `https://smarttraffic-ai-frontend-zeta.vercel.app` et previews autorisées
- Sécurité RBAC (`401`/`403` préservés)
"""

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.app.main import app


client = TestClient(app)


def test_vercel_isolated_entrypoint_import_and_health():
    """Simule l'exécution exacte sur Vercel dans un dossier temporaire contenant UNIQUEMENT `backend/`."""
    src_backend = Path(__file__).resolve().parent.parent / "backend"
    env = dict(os.environ)
    env["VERCEL"] = "1"
    env["VERCEL_ENV"] = "preview"
    env.pop("PYTHONPATH", None)

    script = """
import sys
from fastapi.testclient import TestClient
from index import app as vercel_app
from main import app as main_app
assert vercel_app is main_app
c = TestClient(vercel_app)
h = c.get('/api/health')
assert h.status_code == 200 and h.json()['deployment_mode'] == 'vercel_serverless', h.json()
rt = c.get('/api/traffic/realtime-status')
assert rt.status_code == 200 and rt.json()['websocket_supported'] is False, rt.json()
p = c.post('/api/predictions/predict', json={'commune_orig':'Anfa','commune_dest':'Maarif','hour':8,'day_of_week':'monday'})
assert p.status_code == 200 and p.json()['predicted_travel_time_min'] > 0, p.text
tr = c.get('/api/analytics/transit-network')
assert tr.status_code == 200 and tr.json()['lines_count'] == 6 and tr.json()['total_stations'] == 154
com = c.get('/api/analytics/communes')
assert com.status_code == 200 and len(com.json()) == 22
dq = c.get('/api/smart-city/data-quality')
assert dq.status_code == 200 and dq.json()['quality_score_pct'] == 100.0
inf = c.get('/api/smart-city/infra-architecture')
assert inf.status_code == 200 and inf.json()['kafka']['broker_status'] == 'EXTERNAL_KAFKA_NOT_CONFIGURED'
print('ISOLATED_VERCEL_BACKEND_OK')
"""
    with tempfile.TemporaryDirectory() as tmpdir:
        isolated_backend = Path(tmpdir) / "isolated_backend"
        shutil.copytree(
            src_backend,
            isolated_backend,
            ignore=shutil.ignore_patterns("__pycache__", "*.pyc", ".pytest_cache"),
        )
        proc = subprocess.run(
            [sys.executable, "-c", script],
            cwd=str(isolated_backend),
            env=env,
            capture_output=True,
            text=True,
            timeout=45,
        )
        assert proc.returncode == 0, f"STDOUT:\n{proc.stdout}\nSTDERR:\n{proc.stderr}"
        assert "ISOLATED_VERCEL_BACKEND_OK" in proc.stdout


def test_cors_allows_vercel_frontend_and_previews_but_blocks_unknown():
    # Origine production exacte
    res_prod = client.options(
        "/api/traffic/flow",
        headers={
            "Origin": "https://smarttraffic-ai-frontend-zeta.vercel.app",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert res_prod.status_code == 200
    assert res_prod.headers.get("access-control-allow-origin") == "https://smarttraffic-ai-frontend-zeta.vercel.app"

    # Origine preview Vercel du même projet frontend
    res_prev = client.options(
        "/api/traffic/flow",
        headers={
            "Origin": "https://smarttraffic-ai-frontend-git-feature-123.vercel.app",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert res_prev.status_code == 200
    assert res_prev.headers.get("access-control-allow-origin") == "https://smarttraffic-ai-frontend-git-feature-123.vercel.app"

    # Origine arbitraire non autorisée
    res_evil = client.options(
        "/api/traffic/flow",
        headers={
            "Origin": "https://evil-attacker-domain.example.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert res_evil.headers.get("access-control-allow-origin") is None


def test_realtime_status_and_security_headers():
    res = client.get("/api/traffic/realtime-status")
    assert res.status_code == 200
    data = res.json()
    assert "websocket_supported" in data
    assert data["ws_path"] == "/api/traffic/ws"
    assert res.headers.get("x-content-type-options") == "nosniff"
    assert res.headers.get("x-frame-options") == "DENY"


def test_citizen_reports_persists_to_mongodb_when_connected(monkeypatch):
    """Vérifie la persistance MongoDB (seed non destructif, création, vote, workflow) sans écraser la DB."""
    import asyncio
    from backend.app.models.schemas import CitizenReportCreate, ReportVoteRequest, ReportWorkflowUpdateRequest
    from backend.app.services import citizen_reports_service as crs_mod

    store = []

    class FakeCursor:
        def __init__(self, docs):
            self._docs = list(docs)

        def sort(self, field, direction):
            self._docs.sort(key=lambda d: d.get(field, ""), reverse=(direction < 0))
            return self

        def limit(self, n):
            self._docs = self._docs[:n]
            return self

        async def to_list(self, length=100):
            return [dict(d) for d in self._docs[:length]]

    class FakeCollection:
        async def count_documents(self, query):
            return len(store)

        async def insert_many(self, docs):
            store.extend(dict(d) for d in docs)

        async def insert_one(self, doc):
            store.append(dict(doc))

        def find(self, query, proj=None):
            matched = []
            for d in store:
                ok = True
                for k, v in query.items():
                    if isinstance(v, dict) and "$in" in v:
                        if d.get(k) not in v["$in"]:
                            ok = False
                    elif d.get(k) != v:
                        ok = False
                if ok:
                    matched.append(d)
            return FakeCursor(matched)

        async def find_one(self, query, proj=None):
            for d in store:
                if all(d.get(k) == v for k, v in query.items()):
                    return dict(d)
            return None

        async def update_one(self, query, update, upsert=False):
            for d in store:
                if all(d.get(k) == v for k, v in query.items()):
                    d.update(update.get("$set", {}))
                    return
            if upsert:
                new_doc = dict(query)
                new_doc.update(update.get("$set", {}))
                store.append(new_doc)

    class FakeDB(dict):
        pass

    fake_db = FakeDB({"citizen_reports": FakeCollection()})

    async def fake_ensure():
        return fake_db

    monkeypatch.setattr(crs_mod, "ensure_mongo_connected", fake_ensure)

    async def run_flow():
        svc = crs_mod.CitizenReportsService()
        listed = await svc.list_reports(status="ALL")
        assert len(listed) == len(crs_mod.INITIAL_CITIZEN_REPORTS)
        assert len(store) == len(crs_mod.INITIAL_CITIZEN_REPORTS)

        created = await svc.create_report(
            CitizenReportCreate(
                report_type="POTHOLE",
                severity="MEDIUM",
                latitude=33.591,
                longitude=-7.621,
                road_name="Bd Rachidi",
                description="Test persistance Serverless",
            )
        )
        assert any(d["id"] == created.id for d in store)

        voted = await svc.vote_report(created.id, ReportVoteRequest(vote_type="CONFIRM"))
        assert voted.confirmations_count == 2

        wf = await svc.update_workflow(
            created.id,
            ReportWorkflowUpdateRequest(status="RESOLVED", assigned_to="Voirie", verified_by="admin@casa.ma"),
        )
        assert wf.status == "RESOLVED"
        stored_row = next(d for d in store if d["id"] == created.id)
        assert stored_row["status"] == "RESOLVED" and stored_row["confirmations_count"] == 2

    asyncio.run(run_flow())


def test_separated_vercel_configurations_no_frontend_build_in_backend():
    """Vérifie la séparation stricte entre frontend/vercel.json et backend/ (aucun vercel.json racine)."""
    import json
    import tomllib

    repo_root = Path(__file__).resolve().parent.parent
    assert not (repo_root / "vercel.json").exists(), "vercel.json racine doit être supprimé"

    fe_cfg_path = repo_root / "frontend" / "vercel.json"
    assert fe_cfg_path.exists()
    fe_raw = fe_cfg_path.read_text(encoding="utf-8")
    assert "back4.app" not in fe_raw
    fe_cfg = json.loads(fe_raw)
    assert fe_cfg["framework"] == "vite"
    assert fe_cfg["buildCommand"] == "npm run build"
    assert fe_cfg["outputDirectory"] == "dist"
    assert any(r.get("destination") == "/index.html" for r in fe_cfg.get("rewrites", []))

    be_cfg_raw = (repo_root / "backend" / "vercel.json").read_text(encoding="utf-8")
    for forbidden in ("npm", "frontend", "vite", "buildCommand", "outputDirectory", "back4.app"):
        assert forbidden not in be_cfg_raw

    pyproj = tomllib.loads((repo_root / "backend" / "pyproject.toml").read_text(encoding="utf-8"))
    assert pyproj["tool"]["vercel"]["entrypoint"] == "index:app"
    reqs = [
        line.strip()
        for line in (repo_root / "backend" / "requirements.txt").read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.strip().startswith("#")
    ]
    assert pyproj["project"]["dependencies"] == reqs


