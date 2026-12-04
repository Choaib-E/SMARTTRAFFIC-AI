"""
Suite complète de validation E2E SmartTraffic AI :
1. Casablanca Traffic-Aware + ML : Twin Center -> Morocco Mall
2. Casablanca Proximité & IA : Maarif -> Anfa
3. Casablanca Ouest/Est : Sidi Maarouf -> Casa Voyageurs
4. Casablanca Nord/Sud : Ain Sebaa -> Technopark
5. Maroc Régional : Marrakech -> Essaouira (OSRM Global)
6. International : Paris -> Versailles (OSRM Global)
7. International : Madrid -> Toledo (OSRM Global)
8. International : New York -> Brooklyn (OSRM Global)
9. International : London -> Heathrow (OSRM Global)
10. Modes Multimodaux distincts : Voiture vs Vélo vs Marche à pied (distances/temps réels distincts)
11. Étapes intermédiaires (Waypoints) & Override de stratégie
12. Géocodage mondial & POI Proximité (Photon/Nominatim)
13. GTFS Casatramway/Busway (154 stations, 6 lignes, fréquences) + Couches OSM PBF (ONCF & Autoroutes)
14. Intégrité source_type (pas de LIVE mensonger sans clé TomTom) & Télémétrie Supervision (86.97% R²)
15. Analytics complets : 22 communes avec pics matin/soir, Heatmap 7x24, Accidents 2022-2024, Météo 2024, Forecast ML multi-horizons
"""
import sys
import json
import urllib.request
import urllib.parse
import urllib.error

BACKEND_BASE = "http://127.0.0.1:8000/api"


def post_json(path: str, payload: dict, timeout: int = 12) -> dict:
    req = urllib.request.Request(
        f"{BACKEND_BASE}{path}",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    res = urllib.request.urlopen(req, timeout=timeout)
    return json.loads(res.read().decode("utf-8"))


def get_json(path: str, timeout: int = 12):
    req = urllib.request.Request(f"{BACKEND_BASE}{path}", headers={"User-Agent": "SmartTrafficTest/1.0"})
    res = urllib.request.urlopen(req, timeout=timeout)
    return json.loads(res.read().decode("utf-8"))


def run_test(name, func):
    try:
        print(f"[*] {name}...", end=" ")
        func()
        print("-> [SUCCÈS]")
        return True
    except Exception as e:
        print(f"-> [ÉCHEC]: {e}")
        return False


def test_casa_routes():
    cases = [
        ("Twin Center -> Morocco Mall", (33.5852, -7.6321), (33.5780, -7.7050), 6.0, 16.0),
        ("El Maarif -> Anfa", (33.5830, -7.6350), (33.5890, -7.6550), 1.5, 8.0),
        ("Sidi Maarouf -> Casa Voyageurs", (33.5256, -7.6369), (33.5906, -7.5923), 6.5, 15.0),
        ("Ain Sebaa -> Technopark", (33.6063, -7.5271), (33.5450, -7.6360), 10.0, 22.0),
    ]
    for label, o, d, dmin, dmax in cases:
        data = post_json("/routes/calculate", {
            "origin": {"lat": o[0], "lon": o[1]},
            "destination": {"lat": d[0], "lon": d[1]},
            "travel_mode": "driving",
            "preference": "fastest"
        })
        assert data["in_casablanca"] is True, f"{label} devrait être dans Casablanca"
        assert data["routing_strategy"] == "CASABLANCA_TRAFFIC_AWARE"
        assert data["ml_corridor_insight"] is not None
        assert len(data["routes"]) >= 1
        r0 = data["routes"][0]
        assert dmin <= r0["distance_km"] <= dmax, f"{label} distance atypique: {r0['distance_km']}"
        assert len(r0["polyline"]) >= 10 and len(r0.get("steps", [])) >= 2


def test_global_routes():
    cases = [
        ("Marrakech -> Essaouira", (31.6295, -7.9811), (31.5085, -9.7595), 160.0, 215.0),
        ("Paris -> Versailles", (48.8584, 2.2945), (48.8049, 2.1204), 12.0, 26.0),
        ("Madrid -> Toledo", (40.4168, -3.7038), (39.8628, -4.0273), 65.0, 90.0),
        ("New York -> Brooklyn", (40.7488, -73.9857), (40.7023, -73.9964), 4.0, 14.0),
        ("London -> Heathrow", (51.5074, -0.1278), (51.4700, -0.4543), 22.0, 36.0),
    ]
    for label, o, d, dmin, dmax in cases:
        data = post_json("/routes/calculate", {
            "origin": {"lat": o[0], "lon": o[1]},
            "destination": {"lat": d[0], "lon": d[1]},
            "travel_mode": "driving"
        })
        assert data["in_casablanca"] is False, f"{label} ne doit pas être dans Casablanca"
        assert data["routing_strategy"] == "GLOBAL_SHORTEST_DISTANCE"
        assert data.get("ml_corridor_insight") is None
        r0 = data["routes"][0]
        assert r0["delay_min"] == 0.0, f"{label} ne doit pas inventer de retard"
        assert dmin <= r0["distance_km"] <= dmax, f"{label} distance hors plage: {r0['distance_km']}"
        assert len(r0["polyline"]) >= 15 and len(r0.get("steps", [])) >= 2


def test_multimodal_distinct():
    o, d = {"lat": 33.5852, "lon": -7.6321}, {"lat": 33.5890, "lon": -7.6550}
    car = post_json("/routes/calculate", {"origin": o, "destination": d, "travel_mode": "driving"})["routes"][0]
    walk = post_json("/routes/calculate", {"origin": o, "destination": d, "travel_mode": "walking"})["routes"][0]
    bike = post_json("/routes/calculate", {"origin": o, "destination": d, "travel_mode": "cycling"})["routes"][0]
    assert walk["duration_min"] > bike["duration_min"] > car["duration_min"] * 0.5
    assert walk["duration_min"] >= 20.0, f"Durée piétonne trop rapide (bug profil?): {walk['duration_min']}"


def test_waypoints_and_override():
    res = post_json("/routes/calculate", {
        "origin": {"lat": 33.5852, "lon": -7.6321},
        "waypoints": [{"lat": 33.5906, "lon": -7.5923}],
        "destination": {"lat": 33.5450, "lon": -7.6360},
        "routing_mode": "shortest_distance"
    })
    assert res["routing_strategy"] == "GLOBAL_SHORTEST_DISTANCE"
    assert len(res["routes"]) >= 1 and res["routes"][0]["distance_km"] >= 8.0


def test_geocoding_and_nearby():
    res = get_json(f"/geocoding/search?q={urllib.parse.quote('Twin Center Casablanca')}&limit=3")
    assert len(res) >= 1 and "lat" in res[0]
    nearby = get_json("/geocoding/nearby?lat=33.5852&lon=-7.6321&category=fuel&limit=5")
    assert isinstance(nearby, list) and len(nearby) >= 1


def test_transit_and_osm_layers():
    tr = get_json("/analytics/transit-network")
    assert tr["total_stations"] == 154
    assert tr["lines_count"] == 6
    assert any(len(l.get("polylines_all_directions", [])) == 2 for l in tr["lines"])
    assert len(tr.get("train_stations", [])) >= 10
    assert len(tr.get("railways", [])) >= 50
    assert len(tr.get("motorways", [])) >= 50


def test_data_integrity_and_telemetry():
    flow = get_json("/traffic/flow")
    # Sans vraie clé TomTom dans .env, ne jamais mentir LIVE
    assert flow["source_type"] == "HISTORICAL", f"source_type mensonger: {flow['source_type']}"
    assert len(flow["segments"][0]["coordinates"]) >= 20, "Segments doivent suivre les géométries OSM réelles"
    inc = get_json("/traffic/incidents")
    assert all(i["source_type"] != "LIVE" for i in inc)
    metrics = get_json("/predictions/models-metrics")
    champ = metrics.get("champion_model", "Hist_Gradient_Boosting")
    assert metrics["models_comparison"][champ]["r2_score"] == 0.8697
    # Vérifier le verrouillage de /admin/system-status sans jeton ADMIN
    req = urllib.request.Request(f"{BACKEND_BASE}/admin/system-status")
    try:
        urllib.request.urlopen(req, timeout=10)
        raise AssertionError("/admin/system-status aurait dû retourner HTTP 401 sans authentification")
    except urllib.error.HTTPError as exc:
        assert exc.code == 401, f"Attendu 401 sur /admin/system-status sans token, obtenu {exc.code}"


def test_analytics_and_forecast():
    communes = get_json("/analytics/communes")
    assert len(communes) == 22
    assert "morning_peak" in communes[0] and "evening_peak" in communes[0] and "critical_routes" in communes[0]
    heatmap = get_json("/analytics/heatmap")
    assert len(heatmap) == 168
    acc = get_json("/analytics/accidents")
    assert len(acc["years"]) == 3
    wh = get_json("/analytics/weather-historical")
    assert wh["total_observations"] == 8784
    fc = post_json("/predictions/forecast", {"commune_orig": "Maarif", "commune_dest": "Anfa", "hour": 8, "day_of_week": "monday"})
    assert len(fc["horizons"]) == 5 and len(fc["hourly_curve"]) == 24
    assert fc["current"]["resolved_origin"] == "El Maarif"


if __name__ == "__main__":
    suite = [
        ("Itinéraires Casablanca Traffic-Aware + ML (4 axes)", test_casa_routes),
        ("Itinéraires Mondiaux OSRM (5 villes internationales/régionales)", test_global_routes),
        ("Modes Multimodaux distincts (Voiture / Vélo / Marche)", test_multimodal_distinct),
        ("Étapes intermédiaires (Waypoints) & Override Mode", test_waypoints_and_override),
        ("Géocodage Mondial Photon & Services de proximité POI", test_geocoding_and_nearby),
        ("GTFS Casatramway (154 stations, 6 lignes) & OSM PBF (ONCF/Autoroutes)", test_transit_and_osm_layers),
        ("Intégrité source_type, Segments OSM & Télémétrie Supervision", test_data_integrity_and_telemetry),
        ("Analytique 22 Communes, Heatmap 7x24, Accidents, Météo & Forecast ML", test_analytics_and_forecast),
    ]
    ok = True
    for name, fn in suite:
        if not run_test(name, fn):
            ok = False
    if ok:
        print("\nTOUS LES TESTS DE VÉRIFICATION COMPLÈTE ONT RÉUSSI !")
        sys.exit(0)
    else:
        print("\nDES ÉCHECS ONT ÉTÉ DÉTECTÉS.")
        sys.exit(1)
