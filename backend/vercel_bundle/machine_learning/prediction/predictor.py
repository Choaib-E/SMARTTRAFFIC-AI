"""
SmartTraffic AI — Inférence & Prédiction du Trafic Routier
Module d'inférence avec calcul d'intervalles de confiance à 95%,
validation stricte des entrées et repli robuste en cas de données hors domaine.
"""

import math
import os
import sys
import joblib
import numpy as np
import pandas as pd
from pathlib import Path
from typing import Dict, Any, Optional

sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))
from machine_learning.features import build_features

try:
    from backend.app.core.paths import resolve_project_path as _resolve_path
except Exception:
    _resolve_path = lambda p: Path(p)

MODEL_PATH = _resolve_path("machine_learning/models/traffic_model.joblib")
COMMUNE_PAIRS_CACHE_PATH = _resolve_path("dataset/processed/commune_pairs_ref.parquet")
COMMUNES_META_PATH = _resolve_path("dataset/processed/communes_metadata.parquet")


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (math.sin(dlat / 2) ** 2 +
         math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2)
    return 2 * R * math.atan2(math.sqrt(a), math.sqrt(1 - a))


class TrafficPredictor:
    def __init__(self, model_path: Path = MODEL_PATH):
        self.model_path = model_path
        self.bundle = None
        self.model = None
        self.encoder = None
        self.residual_std = 2.5
        self.pairs_ref = {}
        self.commune_centroids = {}
        self._load_model()
        self._load_pairs_reference()

    def _load_model(self):
        if not self.model_path.exists():
            print(f"Modèle non trouvé à {self.model_path}. Le modèle doit être entraîné.")
            return
        self.bundle = joblib.load(self.model_path)
        self.model = self.bundle["model"]
        self.encoder = self.bundle["encoder"]
        self.residual_std = self.bundle.get("residual_std", 2.5)

    def _load_pairs_reference(self):
        # Charge les constantes médianes par commune et les centroïdes géographiques réels
        traffic_data = _resolve_path("dataset/processed/traffic")
        if traffic_data.exists():
            try:
                df = pd.read_parquet(traffic_data, columns=["commune_orig", "commune_dest", "distance_km", "free_flow_time_min"])
                ref = df.groupby(["commune_orig", "commune_dest"]).agg(
                    distance_km=("distance_km", "median"),
                    free_flow_time_min=("free_flow_time_min", "median")
                )
                self.pairs_ref = ref.to_dict(orient="index")
            except Exception as e:
                print(f"Note chargement référence OD : {e}")

        if COMMUNES_META_PATH.exists():
            try:
                meta = pd.read_parquet(COMMUNES_META_PATH)
                for _, r in meta.iterrows():
                    cname = str(r.get("Commune", "")).strip()
                    if cname and pd.notna(r.get("latitude")) and pd.notna(r.get("longitude")):
                        self.commune_centroids[cname] = (float(r["latitude"]), float(r["longitude"]))
            except Exception as e:
                print(f"Note chargement centroïdes communes : {e}")

    def predict(
        self,
        commune_orig: str,
        commune_dest: str,
        hour: int,
        day_of_week: Optional[str] = None,
        day_index: Optional[int] = None
    ) -> Dict[str, Any]:
        """
        Prédit le temps de parcours, la vitesse et le TTI pour un trajet donné.
        """
        if self.model is None:
            self._load_model()
            if self.model is None:
                raise RuntimeError("Le modèle ML n'est pas encore entraîné.")

        # 1. Validation des entrées
        if not (0 <= hour <= 23):
            raise ValueError(f"L'heure doit être comprise entre 0 et 23 (reçu : {hour})")

        day_names = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
        if day_index is None:
            if day_of_week is not None:
                day_clean = day_of_week.strip().lower()
                if day_clean not in day_names:
                    raise ValueError(f"Jour de semaine inconnu : {day_of_week}")
                day_index = day_names.index(day_clean)
            else:
                day_index = 0  # Défaut : Lundi
        else:
            if not (0 <= day_index <= 6):
                raise ValueError(f"L'index du jour doit être entre 0 et 6 (reçu : {day_index})")
            day_clean = day_names[day_index]

        is_weekend = day_index in [5, 6]

        # 2. Normalisation des noms de communes & récupération des constantes OD
        commune_aliases = {
            "maarif": "El Maarif",
            "el maarif": "El Maarif",
            "ain sebaa": "Ain Sebaa",
            "ain sebâa": "Ain Sebaa",
            "sidi belyout": "Sidi Belyout",
            "hay mohammadi": "Hay Mohammadi",
            "sidi maarouf": "Sidi Maarouf",
            "anfa": "Anfa",
        }
        canonical_map = {}
        for orig_c, dest_c in self.pairs_ref.keys():
            canonical_map[orig_c.lower()] = orig_c
            canonical_map[dest_c.lower()] = dest_c

        orig_norm = commune_aliases.get(commune_orig.strip().lower(), canonical_map.get(commune_orig.strip().lower(), commune_orig.strip()))
        dest_norm = commune_aliases.get(commune_dest.strip().lower(), canonical_map.get(commune_dest.strip().lower(), commune_dest.strip()))

        od_key = (orig_norm, dest_norm)
        if od_key in self.pairs_ref:
            distance_km = float(self.pairs_ref[od_key]["distance_km"])
            raw_ff = float(self.pairs_ref[od_key]["free_flow_time_min"])
            # Plancher physique : en agglomération, le flux libre n'excède pas 50 km/h
            free_flow_min = max(raw_ff, (distance_km / 50.0) * 60.0)
        elif orig_norm in self.commune_centroids and dest_norm in self.commune_centroids:
            lat1, lon1 = self.commune_centroids[orig_norm]
            lat2, lon2 = self.commune_centroids[dest_norm]
            direct_km = _haversine_km(lat1, lon1, lat2, lon2)
            # Coefficient de détour routier urbain réaliste (1.28)
            distance_km = round(max(1.8, direct_km * 1.28), 2)
            free_flow_min = round(max(2.0, (distance_km / 42.0) * 60.0), 1)
        else:
            distance_km = 6.5
            free_flow_min = 9.0

        # 3. Construction du DataFrame pour inférence
        input_row = pd.DataFrame([{
            "hour": hour,
            "day_index": day_index,
            "day_of_week": day_clean,
            "is_weekend": is_weekend,
            "commune_orig": orig_norm,
            "commune_dest": dest_norm,
            "distance_km": distance_km,
            "free_flow_time_min": free_flow_min
        }])

        X, _, _, _ = build_features(input_row, encoder=self.encoder, is_training=False)

        # 4. Inférence
        pred_time = float(self.model.predict(X)[0])
        pred_time = max(1.5, pred_time)

        # Intervalle de confiance à 95% (+/- 1.96 * sigma)
        margin = 1.96 * self.residual_std
        ci_lower = max(1.5, pred_time - margin)
        ci_upper = pred_time + margin

        # 5. Dérivation de la vitesse et du TTI
        pred_speed = round(distance_km / (pred_time / 60.0), 1)
        pred_speed = max(5.0, min(80.0, pred_speed))

        pred_tti = round(pred_time / free_flow_min, 2)
        pred_tti = max(1.0, pred_tti)

        # Sévérité de congestion
        if pred_tti < 1.15:
            congestion_level = "FLUID"
        elif pred_tti < 1.40:
            congestion_level = "MODERATE"
        elif pred_tti < 1.80:
            congestion_level = "HEAVY"
        else:
            congestion_level = "CRITICAL"

        return {
            "origin": commune_orig,
            "destination": commune_dest,
            "hour": hour,
            "day_of_week": day_clean,
            "distance_km": round(distance_km, 2),
            "free_flow_time_min": round(free_flow_min, 1),
            "predicted_travel_time_min": round(pred_time, 1),
            "predicted_speed_kmh": pred_speed,
            "predicted_tti": pred_tti,
            "congestion_level": congestion_level,
            "confidence_interval_95": {
                "lower_min": round(ci_lower, 1),
                "upper_min": round(ci_upper, 1),
                "margin_min": round(margin, 1)
            },
            "model_version": self.bundle.get("model_name", "Hist_Gradient_Boosting"),
            "resolved_origin": orig_norm,
            "resolved_destination": dest_norm,
            "source_type": "HISTORICAL"
        }

    def predict_forecast(
        self,
        commune_orig: str,
        commune_dest: str,
        hour: int,
        day_of_week: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Génère des prédictions multi-horizons (+15m, +30m, +60m, +2h, +3h)
        ainsi que la courbe complète sur 24 heures et une explication IA lisible.
        """
        current = self.predict(commune_orig, commune_dest, hour, day_of_week=day_of_week)

        # Prédictions horaires sur les 24 heures
        hourly_curve = []
        for h in range(24):
            p = self.predict(commune_orig, commune_dest, h, day_of_week=day_of_week)
            hourly_curve.append({
                "hour": h,
                "predicted_travel_time_min": p["predicted_travel_time_min"],
                "predicted_speed_kmh": p["predicted_speed_kmh"],
                "predicted_tti": p["predicted_tti"],
                "congestion_level": p["congestion_level"]
            })

        # Horizons court/moyen terme interpolés entre créneau actuel et suivant
        h_next1 = hourly_curve[(hour + 1) % 24]
        h_next2 = hourly_curve[(hour + 2) % 24]
        h_next3 = hourly_curve[(hour + 3) % 24]

        def interp(a: float, b: float, w: float) -> float:
            return round(a * (1.0 - w) + b * w, 1)

        horizons = [
            {
                "horizon_label": "+15 min",
                "minutes_ahead": 15,
                "predicted_travel_time_min": interp(current["predicted_travel_time_min"], h_next1["predicted_travel_time_min"], 0.25),
                "predicted_speed_kmh": interp(current["predicted_speed_kmh"], h_next1["predicted_speed_kmh"], 0.25),
                "predicted_tti": round(current["predicted_tti"] * 0.75 + h_next1["predicted_tti"] * 0.25, 2)
            },
            {
                "horizon_label": "+30 min",
                "minutes_ahead": 30,
                "predicted_travel_time_min": interp(current["predicted_travel_time_min"], h_next1["predicted_travel_time_min"], 0.5),
                "predicted_speed_kmh": interp(current["predicted_speed_kmh"], h_next1["predicted_speed_kmh"], 0.5),
                "predicted_tti": round(current["predicted_tti"] * 0.5 + h_next1["predicted_tti"] * 0.5, 2)
            },
            {
                "horizon_label": "+60 min",
                "minutes_ahead": 60,
                "predicted_travel_time_min": h_next1["predicted_travel_time_min"],
                "predicted_speed_kmh": h_next1["predicted_speed_kmh"],
                "predicted_tti": h_next1["predicted_tti"]
            },
            {
                "horizon_label": "+2 heures",
                "minutes_ahead": 120,
                "predicted_travel_time_min": h_next2["predicted_travel_time_min"],
                "predicted_speed_kmh": h_next2["predicted_speed_kmh"],
                "predicted_tti": h_next2["predicted_tti"]
            },
            {
                "horizon_label": "+3 heures",
                "minutes_ahead": 180,
                "predicted_travel_time_min": h_next3["predicted_travel_time_min"],
                "predicted_speed_kmh": h_next3["predicted_speed_kmh"],
                "predicted_tti": h_next3["predicted_tti"]
            }
        ]

        best_hour_pt = min(hourly_curve, key=lambda x: x["predicted_travel_time_min"])
        worst_hour_pt = max(hourly_curve, key=lambda x: x["predicted_travel_time_min"])
        diff_vs_best = round(current["predicted_travel_time_min"] - best_hour_pt["predicted_travel_time_min"], 1)

        if current["congestion_level"] in ("HEAVY", "CRITICAL"):
            explanation = (
                f"Corridor fortement sollicité à {hour:02d}h00 (TTI {current['predicted_tti']}x). "
                f"Partir vers {best_hour_pt['hour']:02d}h00 permettrait d'économiser environ {diff_vs_best} min."
            )
        elif current["congestion_level"] == "MODERATE":
            explanation = (
                f"Trafic modéré sur l'axe {current['resolved_origin']} -> {current['resolved_destination']} à {hour:02d}h00. "
                f"Le pic journalier se situe autour de {worst_hour_pt['hour']:02d}h00 ({worst_hour_pt['predicted_travel_time_min']} min)."
            )
        else:
            explanation = (
                f"Conditions fluides à {hour:02d}h00 (proche du flux libre {current['free_flow_time_min']} min). "
                f"Créneau optimal pour ce trajet inter-communal."
            )

        return {
            "current": current,
            "horizons": horizons,
            "hourly_curve": hourly_curve,
            "best_departure_hour": best_hour_pt["hour"],
            "peak_congestion_hour": worst_hour_pt["hour"],
            "ai_explanation": explanation,
            "feature_contributions": self.explain_prediction(
                commune_orig=commune_orig,
                commune_dest=commune_dest,
                hour=hour,
                day_of_week=day_of_week,
                hourly_curve=hourly_curve
            ),
            "scope_note": "Prédictions basées sur le modèle HistGradientBoosting entraîné sur 73 920 profils historiques Waze Casablanca."
        }

    def explain_prediction(
        self,
        commune_orig: str,
        commune_dest: str,
        hour: int,
        day_of_week: Optional[str] = None,
        hourly_curve: Optional[list] = None
    ) -> Dict[str, Any]:
        """
        Calcule l'explicabilité locale réelle (analyse de sensibilité / contrefactuels sur le modèle)
        pour quantifier l'impact en minutes de l'heure, du jour/week-end et de la congestion du corridor.
        """
        current = self.predict(commune_orig, commune_dest, hour, day_of_week=day_of_week)
        if hourly_curve is None:
            hourly_curve = [
                self.predict(commune_orig, commune_dest, h, day_of_week=day_of_week)
                for h in range(24)
            ]

        avg_24h_min = sum(pt["predicted_travel_time_min"] for pt in hourly_curve) / max(1, len(hourly_curve))
        hour_effect = round(current["predicted_travel_time_min"] - avg_24h_min, 2)

        # Comparaison Jour Ouvré (lundi) vs Week-end (dimanche) à la même heure
        weekday_ref = self.predict(commune_orig, commune_dest, hour, day_of_week="monday")
        weekend_ref = self.predict(commune_orig, commune_dest, hour, day_of_week="sunday")
        day_effect = round(current["predicted_travel_time_min"] - (weekday_ref["predicted_travel_time_min"] + weekend_ref["predicted_travel_time_min"]) / 2.0, 2)

        # Surcoût lié à la congestion pure par rapport au flux libre physique
        congestion_overhead = round(max(0.0, current["predicted_travel_time_min"] - current["free_flow_time_min"]), 2)
        base_distance_min = round(current["free_flow_time_min"], 2)

        factors = [
            {
                "feature": "Distance & Flux Libre Corridor",
                "value_label": f"{current['distance_km']} km (base {base_distance_min} min)",
                "impact_min": base_distance_min,
                "direction": "baseline"
            },
            {
                "feature": "Créneau Horaire (sin/cos heure)",
                "value_label": f"{hour:02d}h00 vs moyenne 24h",
                "impact_min": hour_effect,
                "direction": "up" if hour_effect > 0.2 else ("down" if hour_effect < -0.2 else "neutral")
            },
            {
                "feature": "Congestion Structurelle O-D",
                "value_label": f"{current['resolved_origin']} → {current['resolved_destination']}",
                "impact_min": congestion_overhead,
                "direction": "up" if congestion_overhead > 1.5 else "neutral"
            },
            {
                "feature": "Profil Jour / Week-end",
                "value_label": current["day_of_week"].capitalize(),
                "impact_min": day_effect,
                "direction": "up" if day_effect > 0.2 else ("down" if day_effect < -0.2 else "neutral")
            }
        ]

        return {
            "baseline_free_flow_min": base_distance_min,
            "predicted_total_min": current["predicted_travel_time_min"],
            "confidence_95_margin_min": current["confidence_interval_95"]["margin_min"],
            "factors": factors
        }

# Instance singleton
_predictor_instance = None

def get_predictor() -> TrafficPredictor:
    global _predictor_instance
    if _predictor_instance is None:
        _predictor_instance = TrafficPredictor()
    return _predictor_instance
