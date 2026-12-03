from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)


def test_data_catalog_and_quality_expectations():
    cat_res = client.get("/api/smart-city/data-catalog")
    assert cat_res.status_code == 200
    cat = cat_res.json()
    assert cat["datasets_count"] == 7
    ids = {d["id"] for d in cat["datasets"]}
    assert {"waze_casablanca", "osm_morocco_pbf", "narsa_accidents", "casatransport_gtfs"}.issubset(ids)

    qual_res = client.get("/api/smart-city/data-quality")
    assert qual_res.status_code == 200
    qual = qual_res.json()
    assert qual["overall_status"] == "PASSED"
    assert qual["total_checks"] == 15
    assert qual["total_passed"] == 15
    assert qual["quality_score_pct"] == 100.0


def test_shap_gnn_and_mlflow_mlops():
    shap_res = client.get("/api/smart-city/shap-summary")
    assert shap_res.status_code == 200
    shap_data = shap_res.json()
    assert len(shap_data.get("top_features", [])) >= 5
    assert shap_data["top_features"][0]["feature"] == "distance_km"

    gnn_res = client.get("/api/smart-city/gnn-benchmark")
    assert gnn_res.status_code == 200
    gnn = gnn_res.json()
    assert gnn["production_status"] == "EXPERIMENTAL_BENCHMARK"
    assert gnn["metrics"]["r2_score"] > 0.7

    mlf_res = client.get("/api/smart-city/mlflow-experiments")
    assert mlf_res.status_code == 200
    mlf = mlf_res.json()
    assert len(mlf.get("runs", [])) >= 3
    run_names = {r["name"] for r in mlf["runs"]}
    assert "Hist_Gradient_Boosting" in run_names


def test_accident_risk_and_cv_capability():
    risk_res = client.get("/api/smart-city/accident-risk")
    assert risk_res.status_code == 200
    risk = risk_res.json()
    assert risk["evaluated_segments"] >= 1
    first = risk["segments_risk"][0]
    assert 0 <= first["risk_index"] <= 100

    cv_res = client.get("/api/smart-city/computer-vision")
    assert cv_res.status_code == 200
    cv = cv_res.json()
    assert cv["privacy_compliance"]["facial_recognition"] is False


def test_osm_parkings_and_proximity_search():
    all_res = client.get("/api/smart-city/parkings")
    assert all_res.status_code == 200
    assert all_res.json()["count"] >= 200

    near_res = client.get("/api/smart-city/parkings?lat=33.593&lon=-7.619&radius_m=2000")
    assert near_res.status_code == 200
    near = near_res.json()
    assert near["mode"] == "PROXIMITY_FILTERED"
    assert near["count"] >= 1
    assert "distance_m" in near["parkings"][0]


def test_accessibility_air_quality_and_road_quality():
    acc_res = client.get("/api/smart-city/accessibility")
    assert acc_res.status_code == 200
    assert acc_res.json()["total_documented_points"] >= 10

    aq_res = client.get("/api/smart-city/air-quality")
    assert aq_res.status_code == 200
    aq = aq_res.json()
    assert aq["city"] == "Casablanca"
    assert aq["source_type"] in ("LIVE", "UNAVAILABLE")

    rq_res = client.get("/api/smart-city/road-quality")
    assert rq_res.status_code == 200
    assert "total_road_defects" in rq_res.json()


def test_emergency_route_explorer_cities_and_infra():
    em_res = client.get("/api/smart-city/emergency-route?orig_lat=33.596&orig_lon=-7.613&dest_lat=33.575&dest_lon=-7.622")
    assert em_res.status_code == 200
    em = em_res.json()
    assert em["tool_type"] == "DECISION_SUPPORT_ONLY"
    assert len(em["routes"]) >= 1

    exp_res = client.get("/api/smart-city/historical-explorer?commune=Anfa&hour_min=8&hour_max=10")
    assert exp_res.status_code == 200
    exp = exp_res.json()
    assert exp["matched_observations"] > 0
    assert len(exp["hourly_summary"]) == 3

    cmp_res = client.get("/api/smart-city/city-comparison")
    assert cmp_res.status_code == 200
    cities = {c["city"]: c for c in cmp_res.json()["cities"]}
    assert cities["Casablanca"]["status"] == "DATA_VERIFIED"
    assert cities["Rabat"]["status"] == "NOT_AVAILABLE"
    assert cities["Rabat"]["avg_speed_kmh"] is None

    inf_res = client.get("/api/smart-city/infra-architecture")
    assert inf_res.status_code == 200
    inf = inf_res.json()
    assert len(inf["medallion_hdfs"]["zones"]) == 7
    assert inf["road_graph_osm"]["nodes_count"] > 1000

    rg_res = client.get("/api/smart-city/road-graph?limit=200")
    assert rg_res.status_code == 200
    rg = rg_res.json()
    assert rg["nodes_count"] >= 1000
    assert len(rg["edges"]) >= 50
    assert len(rg["roundabouts"]) >= 20
