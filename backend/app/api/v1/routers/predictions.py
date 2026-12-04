from typing import Dict, Any
from fastapi import APIRouter, HTTPException, status
from backend.app.core.paths import resolve_project_path
from backend.app.models.schemas import PredictionRequest, PredictionResponse
from machine_learning.prediction.predictor import get_predictor

router = APIRouter(prefix="/predictions", tags=["Prédictions IA & Machine Learning"])

@router.post("/predict", response_model=PredictionResponse)
async def predict_traffic(req: PredictionRequest):
    """
    Prédit le temps de parcours, la vitesse estimée et le niveau de congestion
    avec intervalle de confiance à 95% pour un trajet inter-communal à Casablanca.
    """
    predictor = get_predictor()
    try:
        res = predictor.predict(
            commune_orig=req.commune_orig,
            commune_dest=req.commune_dest,
            hour=req.hour,
            day_of_week=req.day_of_week,
            day_index=req.day_index
        )
        return PredictionResponse(**res)
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(ve))
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erreur lors de l'inférence du modèle : {e}"
        )

@router.post("/forecast")
async def forecast_traffic(req: PredictionRequest):
    """
    Prédictions multi-horizons (+15m, +30m, +60m, +2h, +3h) et courbe complète sur 24h avec explication IA.
    """
    predictor = get_predictor()
    try:
        return predictor.predict_forecast(
            commune_orig=req.commune_orig,
            commune_dest=req.commune_dest,
            hour=req.hour,
            day_of_week=req.day_of_week
        )
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(ve))
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erreur prévision multi-horizons : {e}"
        )

@router.get("/models-metrics")
async def get_models_metrics():
    """
    Renvoie les métriques d'évaluation réelles mesurées lors de l'entraînement des modèles.
    """
    from backend.app.services.analytics_service import get_analytics_service
    service = get_analytics_service()
    metrics = await service.get_ml_metrics()
    return metrics

@router.get("/registry")
async def get_ml_registry():
    """
    Registre MLOps des modèles entraînés, validation chronologique et étude de faisabilité GNN spatio-temporel.
    """
    import json
    metrics_path = resolve_project_path("machine_learning/models/metrics.json")
    metrics_data = {}
    if metrics_path.exists():
        with open(metrics_path, "r", encoding="utf-8") as f:
            metrics_data = json.load(f)

    champion = metrics_data.get("champion_model", "Hist_Gradient_Boosting")
    comp = metrics_data.get("models_comparison", {})
    versions = []
    for idx, (m_name, m_stats) in enumerate(comp.items()):
        versions.append({
            "version": f"v1.{idx + 1}.0",
            "model_name": m_name,
            "status": "PRODUCTION_CHAMPION" if m_name == champion else "ARCHIVED_CANDIDATE",
            "split_strategy": "Chronologique (Lun-Jeu Train 42,240 / Ven-Dim Test 31,680)",
            "r2_score": m_stats.get("r2_score"),
            "mae_minutes": m_stats.get("mae_minutes"),
            "rmse_minutes": m_stats.get("rmse_minutes"),
            "speed_mae_kmh": m_stats.get("speed_mae_kmh")
        })

    return {
        "registry_name": "SmartTraffic-Casablanca-MLOps",
        "champion_model": champion,
        "artifact_path": "machine_learning/models/traffic_model.joblib",
        "versions": versions,
        "spatial_gnn_research": {
            "status": "EXPERIMENTAL_ARCHITECTURE_READY",
            "candidate_models": ["ST-GCN", "DCRNN", "A3T-GCN"],
            "limitation_reason": (
                "Le dataset Waze Casablanca (73 920 observations) est agrégé par paires inter-communales (22 communes × 24h × 7j) "
                "et ne contient pas encore de séries temporelles continues par arête de graphe routier. "
                "Le modèle tabulaire HistGradientBoosting reste donc le champion validé en production."
            )
        }
    }
