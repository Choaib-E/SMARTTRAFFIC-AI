#!/usr/bin/env python3
"""
SmartTraffic AI — Entraînement et Évaluation des Modèles Machine Learning
Entraînement comparatif de 3 algorithmes (Ridge Baseline, Random Forest, HistGradientBoosting)
sur split chronologique (Lundi-Jeudi train / Vendredi-Dimanche test), calcul des métriques
réelles (MAE, RMSE, R²) et sérialisation du modèle champion.
"""

import os
import sys
import json
import joblib
import numpy as np
import pandas as pd
from pathlib import Path
from sklearn.linear_model import Ridge
from sklearn.ensemble import RandomForestRegressor, HistGradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

# Ajout du dossier racine au sys.path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))
from machine_learning.features import build_features

TRAFFIC_DATA_PATH = Path("dataset/processed/traffic")
MODELS_DIR = Path("machine_learning/models")

def train_and_evaluate():
    print("=== [SmartTraffic AI] Entraînement des Modèles de Prédiction du Trafic ===")
    
    if not TRAFFIC_DATA_PATH.exists():
        raise FileNotFoundError(f"Données traitées introuvables : {TRAFFIC_DATA_PATH}")

    print("Chargement des 73,920 enregistrements nettoyés...")
    df = pd.read_parquet(TRAFFIC_DATA_PATH)
    print(f" -> {len(df):,} lignes chargées.")

    # Nettoyage des valeurs nulles éventuelles
    df = df.dropna(subset=["commune_orig", "commune_dest", "travel_time_min", "distance_km"]).copy()

    # Split chronologique rigoureux :
    # Train : Lundi à Jeudi (day_index 0, 1, 2, 3)
    # Test  : Vendredi à Dimanche (day_index 4, 5, 6)
    train_mask = df["day_index"] <= 3
    test_mask = df["day_index"] > 3

    df_train = df[train_mask].copy()
    df_test = df[test_mask].copy()

    print(f"Partitionnement chronologique :")
    print(f" - Ensemble d'entraînement (Lundi - Jeudi) : {len(df_train):,} observations ({len(df_train)/len(df)*100:.1f}%)")
    print(f" - Ensemble de test / validation (Vendredi - Dimanche) : {len(df_test):,} observations ({len(df_test)/len(df)*100:.1f}%)")

    # Construction des features
    print("Génération de la matrice des variables explicatives...")
    X_train, y_train, encoder, feature_names = build_features(df_train, encoder=None, is_training=True)
    X_test, y_test, _, _ = build_features(df_test, encoder=encoder, is_training=False)
    print(f" -> {X_train.shape[1]} features générées (cycliques temporelles, flux libre, géographie one-hot).")

    # Modèles à évaluer
    models_config = {
        "Linear_Ridge_Baseline": Ridge(alpha=1.0),
        "Hist_Gradient_Boosting": HistGradientBoostingRegressor(
            max_iter=150,
            max_depth=10,
            learning_rate=0.08,
            random_state=42
        ),
        "Random_Forest": RandomForestRegressor(
            n_estimators=100,
            max_depth=16,
            min_samples_split=4,
            n_jobs=-1,
            random_state=42
        )
    }

    results = {}
    best_model_name = None
    best_rmse = float("inf")
    trained_instances = {}

    for name, model in models_config.items():
        print(f"\n--- Entraînement du modèle : {name} ---")
        model.fit(X_train, y_train)
        trained_instances[name] = model

        # Prédictions sur le jeu de test
        y_pred = model.predict(X_test)
        # Sécurité : le temps de parcours ne peut être inférieur à 1.5 minute
        y_pred = np.clip(y_pred, 1.5, None)

        # Calcul des métriques réelles
        mae = float(mean_absolute_error(y_test, y_pred))
        rmse = float(np.sqrt(mean_squared_error(y_test, y_pred)))
        r2 = float(r2_score(y_test, y_pred))
        mape = float(np.mean(np.abs((y_test - y_pred) / np.clip(y_test, 0.5, None))) * 100.0)

        # Calcul de l'erreur sur la vitesse prédite (km/h)
        dist_test = df_test["distance_km"].values
        v_real = dist_test / (y_test / 60.0)
        v_pred = dist_test / (y_pred / 60.0)
        speed_mae = float(mean_absolute_error(v_real, v_pred))

        results[name] = {
            "mae_minutes": round(mae, 3),
            "rmse_minutes": round(rmse, 3),
            "r2_score": round(r2, 4),
            "mape_pct": round(mape, 2),
            "speed_mae_kmh": round(speed_mae, 2)
        }

        print(f"Résultats {name} :")
        print(f"  * MAE Temps de trajet : {mae:.3f} min")
        print(f"  * RMSE                : {rmse:.3f} min")
        print(f"  * R² Score            : {r2:.4f}")
        print(f"  * MAPE                : {mape:.2f}%")
        print(f"  * MAE Vitesse         : {speed_mae:.2f} km/h")

        # Suivi MLOps MLflow (SQLite backend recommandé par MLflow 3.x)
        try:
            import mlflow
            mlflow.set_tracking_uri("sqlite:///machine_learning/mlflow.db")
            mlflow.set_experiment("SmartTraffic-Casablanca-Traffic")
            with mlflow.start_run(run_name=name):
                mlflow.log_param("model_type", name)
                mlflow.log_param("split_strategy", "chronological_mon_thu_vs_fri_sun")
                mlflow.log_param("train_rows", len(df_train))
                mlflow.log_param("test_rows", len(df_test))
                mlflow.log_param("features_count", X_train.shape[1])
                mlflow.log_metrics({
                    "mae_minutes": round(mae, 4),
                    "rmse_minutes": round(rmse, 4),
                    "r2_score": round(r2, 4),
                    "mape_pct": round(mape, 2),
                    "speed_mae_kmh": round(speed_mae, 2)
                })
        except Exception as mlf_err:
            print(f"  [Info MLflow] {mlf_err}")

        if rmse < best_rmse:
            best_rmse = rmse
            best_model_name = name

    print(f"\n==========================================")
    print(f"Modèle Champion sélectionné : {best_model_name} (RMSE = {best_rmse:.3f} min)")
    print(f"==========================================")

    # Calcul de l'écart-type des résidus pour l'intervalle de confiance à 95%
    champion_model = trained_instances[best_model_name]
    y_test_pred = np.clip(champion_model.predict(X_test), 1.5, None)
    residuals = y_test - y_test_pred
    residual_std = float(np.std(residuals))

    # Sauvegarde du modèle champion et de ses dépendances
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    bundle = {
        "model_name": best_model_name,
        "model": champion_model,
        "encoder": encoder,
        "feature_names": feature_names,
        "residual_std": residual_std,
        "metrics": results[best_model_name],
        "training_metadata": {
            "train_samples": len(df_train),
            "test_samples": len(df_test),
            "target": "travel_time_min",
            "features_count": len(feature_names)
        }
    }

    model_file = MODELS_DIR / "traffic_model.joblib"
    joblib.dump(bundle, model_file)
    print(f"Modèle bundle sérialisé dans {model_file}")

    # Export des métriques comparatives complètes
    metrics_file = MODELS_DIR / "metrics.json"
    with open(metrics_file, "w", encoding="utf-8") as f:
        json.dump({
            "champion_model": best_model_name,
            "residual_std": round(residual_std, 3),
            "confidence_margin_95_pct_min": round(1.96 * residual_std, 3),
            "models_comparison": results
        }, f, indent=2, ensure_ascii=False)
    print(f"Métriques exportées dans {metrics_file}")

    # Calcul SHAP Global réel sur un échantillon de validation (500 trajets)
    try:
        import shap
        sample_idx = np.linspace(0, len(X_test) - 1, min(500, len(X_test)), dtype=int)
        X_sample = X_test[sample_idx]
        explainer = shap.TreeExplainer(champion_model)
        shap_vals = explainer.shap_values(X_sample)
        mean_abs_shap = np.mean(np.abs(shap_vals), axis=0)
        shap_ranking = sorted(
            [
                {"feature": feature_names[i], "mean_abs_shap_min": round(float(mean_abs_shap[i]), 4)}
                for i in range(len(feature_names))
            ],
            key=lambda x: x["mean_abs_shap_min"],
            reverse=True
        )
        shap_file = MODELS_DIR / "shap_global_summary.json"
        with open(shap_file, "w", encoding="utf-8") as f:
            json.dump({
                "model": best_model_name,
                "explainer": "shap.TreeExplainer",
                "sample_size": int(len(X_sample)),
                "expected_value_min": round(float(np.mean(explainer.expected_value)), 3),
                "top_features": shap_ranking[:15]
            }, f, indent=2, ensure_ascii=False)
        print(f"Résumé SHAP global exporté dans {shap_file}")
    except Exception as shap_err:
        print(f"[Info SHAP] {shap_err}")

    return bundle

if __name__ == "__main__":
    train_and_evaluate()
