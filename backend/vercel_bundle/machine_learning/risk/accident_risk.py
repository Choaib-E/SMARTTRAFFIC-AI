"""
SmartTraffic AI — Module d'Estimation du Risque Routier (Accident Risk Prediction)
Combine : hiérarchie routière, météorologie réelle (précipitations, vent),
intensité de congestion (TTI) et période horaire.
Distingue explicitement :
- ESTIMATED_RISK_MODEL (indice calculé)
- REAL_REPORTED_ACCIDENT (signalements citoyens / TomTom)
- NATIONAL_AGGREGATE_STATS (bilans NARSA 2022-2024)
"""

from typing import Dict, Any, List


def compute_road_risk_index(
    road_name: str,
    road_type: str,
    current_speed_kmh: float,
    free_flow_speed_kmh: float,
    precipitation_mm: float = 0.0,
    wind_speed_kmh: float = 10.0,
    hour: int = 12,
    active_incidents_near: int = 0
) -> Dict[str, Any]:
    """
    Calcule un indice de risque routier interprétable entre 0 et 100
    (jamais présenté comme une certitude d'accident).
    """
    score = 12.0
    factors: List[Dict[str, Any]] = []

    # 1. Facteur Hiérarchie Routière & Vitesse
    r_type = (road_type or "primary").lower()
    if r_type in ("motorway", "trunk"):
        score += 18.0
        factors.append({"factor": "Axe rapide / Autoroute urbaine", "points": 18, "detail": f"Vitesse libre {free_flow_speed_kmh} km/h"})
    elif r_type == "primary":
        score += 12.0
        factors.append({"factor": "Artère urbaine majeure", "points": 12, "detail": "Conflits carrefours / piétons"})
    else:
        score += 6.0

    # 2. Facteur Congestion & Accordéon de freinage
    ratio = 1.0 - (current_speed_kmh / max(10.0, free_flow_speed_kmh))
    if ratio > 0.55:
        pts = 24.0
        score += pts
        factors.append({"factor": "Rupture sévère de vitesse (effet accordéon)", "points": 24, "detail": f"{current_speed_kmh} vs {free_flow_speed_kmh} km/h"})
    elif ratio > 0.30:
        pts = 14.0
        score += pts
        factors.append({"factor": "Trafic dense / freinages fréquents", "points": 14, "detail": f"Chute de {int(ratio*100)}%"})

    # 3. Facteur Météorologique (adhérence / visibilité)
    if precipitation_mm >= 2.0:
        score += 22.0
        factors.append({"factor": "Chaussée glissante (pluie)", "points": 22, "detail": f"{precipitation_mm:.1f} mm/h"})
    elif precipitation_mm > 0.1:
        score += 10.0
        factors.append({"factor": "Humidité / pluie fine", "points": 10, "detail": f"{precipitation_mm:.1f} mm/h"})

    if wind_speed_kmh >= 40.0:
        score += 8.0
        factors.append({"factor": "Rafales de vent latérales", "points": 8, "detail": f"{wind_speed_kmh:.0f} km/h"})

    # 4. Facteur Période (Nuit / Heures de pointe)
    if hour >= 22 or hour <= 5:
        score += 14.0
        factors.append({"factor": "Visibilité nocturne réduite", "points": 14, "detail": f"{hour:02d}h00"})
    elif hour in (8, 9, 17, 18, 19):
        score += 9.0
        factors.append({"factor": "Pointe pendulaire (flux mixtes 2-roues/autos)", "points": 9, "detail": f"{hour:02d}h00"})

    # 5. Incidents actifs signalés
    if active_incidents_near > 0:
        inc_pts = min(20.0, active_incidents_near * 10.0)
        score += inc_pts
        factors.append({"factor": "Incidents signalés sur l'axe", "points": int(inc_pts), "detail": f"{active_incidents_near} événement(s)"})

    final_score = int(min(100, round(score)))
    if final_score >= 70:
        level = "CRITICAL"
    elif final_score >= 50:
        level = "HIGH"
    elif final_score >= 30:
        level = "MODERATE"
    else:
        level = "LOW"

    return {
        "road_name": road_name,
        "risk_index": final_score,
        "risk_level": level,
        "data_nature": "ESTIMATED_RISK_MODEL",
        "disclaimer": "Indice heuristique multi-facteurs (météo, vitesse, heure, voirie) — ne constitue pas une prédiction certaine d'accident.",
        "contributing_factors": factors
    }
