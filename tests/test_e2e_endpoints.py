#!/usr/bin/env python3
import urllib.request
import json
import sys

def test_endpoint(name, url, method='GET', data=None):
    try:
        req = urllib.request.Request(url, headers={'Content-Type': 'application/json'} if data else {})
        if data:
            req.data = json.dumps(data).encode('utf-8')
        with urllib.request.urlopen(req, timeout=5) as resp:
            body = resp.read().decode('utf-8')
            parsed = json.loads(body)
            print(f"PASS [HTTP {resp.status}] {name}")
            return parsed
    except Exception as e:
        print(f"FAIL {name} -> {e}")
        return None

if __name__ == "__main__":
    print("=== [SmartTraffic AI] VALIDATION DES ENDPOINTS RÉELS VIA PROXY VITE (3000) ET DIRECT (8000) ===")
    test_endpoint("Health Check Direct 8000", "http://127.0.0.1:8000/api/health")
    test_endpoint("Health Check Proxy Vite 3000", "http://127.0.0.1:3000/api/health")
    
    flow = test_endpoint("Traffic Flow", "http://127.0.0.1:3000/api/traffic/flow")
    if flow:
        print(f"   * Troncons charges: {flow.get('total_segments')}, Vitesse: {flow.get('average_speed_kmh')} km/h")
        
    inc = test_endpoint("Traffic Incidents", "http://127.0.0.1:3000/api/traffic/incidents")
    if inc:
        print(f"   * Incidents actifs: {len(inc)}")
        
    summary = test_endpoint("Traffic Summary", "http://127.0.0.1:3000/api/traffic/summary")
    if summary:
        print(f"   * Statut: {summary.get('status')}, Congestion: {summary.get('congestion_ratio')}")
        
    weather = test_endpoint("Weather Current", "http://127.0.0.1:3000/api/weather/current")
    if weather:
        print(f"   * Temp: {weather.get('temperature_c')}C, Condition: {weather.get('condition')}")
        
    pred = test_endpoint(
        "AI Prediction (El Maarif -> Anfa, 18h)",
        "http://127.0.0.1:3000/api/predictions/predict",
        method="POST",
        data={"commune_orig": "El Maarif", "commune_dest": "Anfa", "hour": 18, "day_of_week": "monday"}
    )
    if pred:
        print(f"   * Temps estime: {pred.get('predicted_travel_time_min')} min, Vitesse: {pred.get('predicted_speed_kmh')} km/h, IC 95%: [{pred.get('confidence_interval_95', {}).get('lower_min')}, {pred.get('confidence_interval_95', {}).get('upper_min')}]")

    metrics = test_endpoint("ML Models Metrics", "http://127.0.0.1:3000/api/predictions/models-metrics")
    if metrics:
        print(f"   * Champion: {metrics.get('champion_model')}, R2: {metrics.get('models_comparison', {}).get(metrics.get('champion_model'), {}).get('r2_score')}")

    route = test_endpoint(
        "Route Calculation",
        "http://127.0.0.1:3000/api/routes/calculate",
        method="POST",
        data={
            "origin": {"lat": 33.5852, "lon": -7.6321},
            "destination": {"lat": 33.5450, "lon": -7.6360}
        }
    )
    if route:
        print(f"   * Alternatives calculees: {len(route.get('routes', []))}")

    transit = test_endpoint("Transit Network", "http://127.0.0.1:3000/api/analytics/transit-network")
    if transit:
        print(f"   * Stations tramway: {transit.get('total_stations')}")
