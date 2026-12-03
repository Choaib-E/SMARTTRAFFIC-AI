# Machine Learning, Deep Graph, SHAP & MLOps — SmartTraffic AI

## 1. Données & Stratégie de Validation Chronologique
- **Source** : `dataset/processed/traffic/` (`73 920` observations nettoyées, `51` features cycliques `sin_hour/cos_hour`, flux libre et One-Hot `22` communes).
- **Split anti-fuite strict** :
  - **Train (`Lundi - Jeudi`)** : `42 240` observations (`57.1%`)
  - **Test (`Vendredi - Dimanche`)** : `31 680` observations (`42.9%`)

## 2. Résultats Comparatifs Vérifiés (`train_models.py` & `st_gnn_benchmark.py`)

| Modèle | R² Score | RMSE (min) | MAE (min) | MAPE (%) | MAE Vitesse (km/h) | Statut |
|---|---:|---:|---:|---:|---:|---|
| **`Hist_Gradient_Boosting`** | **0.8697** | **1.216** | 0.878 | 13.90% | 3.50 | **Champion Production** |
| `Random_Forest` | 0.8664 | 1.232 | **0.828** | **12.54%** | **3.06** | Challenger |
| `Spatial-GCN-MLP (k=4)` | 0.7893 | 1.547 | 1.163 | 19.02% | 4.56 | `EXPERIMENTAL_BENCHMARK` |
| `Linear_Ridge_Baseline` | 0.7509 | 1.682 | 1.299 | 21.57% | 5.36 | Baseline linéaire |

## 3. Explicabilité Réelle SHAP (`shap.TreeExplainer`)
Calculée sur le modèle champion et exportée dans `machine_learning/models/shap_global_summary.json` (accessible via `GET /api/smart-city/shap-summary`).
Principales variables contributives identifiées par `TreeExplainer` :
1. `distance_km` (`|SHAP| = 2.6065`)
2. `cos_hour` (`0.1994`)
3. `commune_orig_Assoukhour Assawda` (`0.1944`)
4. `sin_hour` (`0.1754`)
5. `free_flow_time_min` (`0.1470`)

## 4. Tracking MLOps MLflow
- Backend SQLite local : `sqlite:///machine_learning/mlflow.db` (via `mlflow-skinny 3.18.0` + `sqlalchemy 2.1.9`).
- Expérience enregistrée : `SmartTraffic-Casablanca-Traffic` avec **3 runs `FINISHED`** et **15 métriques**.

## 5. Modules Spécialisés Complémentaires
- **Risque d'Accident Multi-Facteurs (`machine_learning/risk/accident_risk.py`)** : score `[0..100]` combinant chute de vitesse, type de voirie, précipitations/vent Open-Meteo, tranche horaire et proximité des signalements citoyens.
- **Vision par Ordinateur Privacy-by-Design (`machine_learning/vision/traffic_cv_analyzer.py`)** : architecture prête pour comptage par voie et classification sur flux caméras autorisés, **sans reconnaissance faciale**, floutage gaussien des plaques (`ROI`) et rétention `0 sec` sur disque (conforme Loi 09-08 CNDP).
