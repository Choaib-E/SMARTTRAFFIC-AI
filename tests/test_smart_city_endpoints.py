import pytest
from fastapi.testclient import TestClient
from backend.app.main import app
from backend.app.api.deps import get_current_admin

client = TestClient(app)

def test_citizen_reports_flow():
    # 1. Lister les signalements existants
    res = client.get("/api/traffic/reports")
    assert res.status_code == 200
    reports = res.json()
    assert isinstance(reports, list)
    assert len(reports) >= 1

    # 2. Créer un nouveau signalement
    new_report = {
        "report_type": "ACCIDENT",
        "severity": "HIGH",
        "latitude": 33.585,
        "longitude": -7.620,
        "road_name": "Boulevard d'Anfa",
        "description": "Test collision mineure sans blessé"
    }
    post_res = client.post("/api/traffic/reports", json=new_report)
    assert post_res.status_code == 201
    created = post_res.json()
    assert created["road_name"] == "Boulevard d'Anfa"
    assert created["confirmations_count"] == 1
    rep_id = created["id"]

    # 3. Voter confirmation
    vote_res = client.post(f"/api/traffic/reports/{rep_id}/vote", json={"vote_type": "CONFIRM"})
    assert vote_res.status_code == 200
    assert vote_res.json()["confirmations_count"] == 2

def test_traffic_anomalies():
    res = client.get("/api/traffic/anomalies")
    assert res.status_code == 200
    anomalies = res.json()
    assert isinstance(anomalies, list)

def test_what_if_simulation():
    req = {
        "closed_road_names": ["Boulevard Zerktouni"],
        "peak_hour": 8,
        "traffic_increase_pct": 20.0
    }
    res = client.post("/api/traffic/simulate-what-if", json=req)
    assert res.status_code == 200
    sim = res.json()
    assert "simulation_id" in sim
    assert len(sim["impacted_segments"]) > 0
    assert len(sim["recommended_detours"]) > 0

def test_eco_routing_calculation():
    req = {
        "distance_km": 15.0,
        "duration_min": 25.0,
        "vehicle_type": "hybrid"
    }
    res = client.post("/api/routes/eco-calculate", json=req)
    assert res.status_code == 200
    data = res.json()
    assert data["vehicle_type"] == "hybrid"
    assert data["total_co2_kg"] > 0
    assert data["savings_vs_gasoline_pct"] > 0

def test_multimodal_routing():
    req = {
        "origin": {"lat": 33.5700, "lon": -7.6400, "address": "Maârif"},
        "destination": {"lat": 33.6000, "lon": -7.6100, "address": "Casa-Port"}
    }
    res = client.post("/api/routes/multimodal", json=req)
    assert res.status_code == 200
    multi = res.json()
    assert len(multi["legs"]) == 3
    assert multi["legs"][0]["mode"] == "DRIVING"
    assert multi["legs"][1]["mode"] == "TRANSIT"
    assert multi["legs"][2]["mode"] == "WALKING"

def test_executive_report_and_csv():
    res_rep = client.get("/api/analytics/executive-report")
    assert res_rep.status_code == 200
    rep = res_rep.json()
    assert "key_metrics" in rep
    assert "strategic_recommendations" in rep

    res_csv = client.get("/api/analytics/export/csv")
    assert res_csv.status_code == 200
    assert "Commune" in res_csv.text

def test_ml_explainability_and_registry():
    fc_res = client.post("/api/predictions/forecast", json={
        "commune_orig": "El Maarif",
        "commune_dest": "Anfa",
        "hour": 8,
        "day_of_week": "monday"
    })
    assert fc_res.status_code == 200
    fc = fc_res.json()
    assert "feature_contributions" in fc
    assert len(fc["feature_contributions"]["factors"]) == 4

    reg_res = client.get("/api/predictions/registry")
    assert reg_res.status_code == 200
    reg = reg_res.json()
    assert reg["champion_model"] == "Hist_Gradient_Boosting"
    assert len(reg["versions"]) >= 3
    assert "spatial_gnn_research" in reg

def test_route_export_gpx_and_kml():
    payload = {
        "origin": {"lat": 33.5852, "lon": -7.6321, "address": "Twin Center"},
        "destination": {"lat": 33.5780, "lon": -7.7050, "address": "Morocco Mall"},
        "travel_mode": "driving",
        "route_name": "Test Export"
    }
    gpx_res = client.post("/api/routes/export/gpx", json=payload)
    assert gpx_res.status_code == 200
    assert "<gpx" in gpx_res.text and "<trkpt" in gpx_res.text

    kml_res = client.post("/api/routes/export/kml", json=payload)
    assert kml_res.status_code == 200
    assert "<kml" in kml_res.text and "<coordinates>" in kml_res.text

def test_live_bigdata_telemetry_probe():
    assert client.get("/api/admin/bigdata-telemetry").status_code == 401
    app.dependency_overrides[get_current_admin] = lambda: {"email": "admin@smarttraffic.ma", "role": "ADMIN"}
    try:
        res = client.get("/api/admin/bigdata-telemetry")
        assert res.status_code == 200
        data = res.json()
        assert "hdfs" in data and "live_verified" in data["hdfs"]
        assert "yarn" in data and "live_verified" in data["yarn"]
        assert "spark" in data and "live_verified" in data["spark"]
        assert "hive" in data and "live_verified" in data["hive"]
    finally:
        app.dependency_overrides.clear()

