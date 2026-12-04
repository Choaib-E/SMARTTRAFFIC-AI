"""
SmartTraffic AI — Feature Engineering Pipeline
Préparation des variables explicatives pour les modèles de Machine Learning.
Transformations cycliques temporelles, encodage des communes et fusion des attributs urbains.
"""

import numpy as np
import pandas as pd
from pathlib import Path
from sklearn.preprocessing import OneHotEncoder

try:
    from backend.app.core.paths import resolve_project_path as _resolve_path
except Exception:
    _resolve_path = lambda p: Path(p)

COMMUNES_META_PATH = _resolve_path("dataset/processed/communes_metadata.parquet")

def build_features(df: pd.DataFrame, encoder=None, is_training: bool = True):
    """
    Construit la matrice des features pour l'entraînement ou l'inférence.
    """
    df = df.copy()

    # 1. Variables temporelles cycliques
    df["sin_hour"] = np.sin(2 * np.pi * df["hour"] / 24.0)
    df["cos_hour"] = np.cos(2 * np.pi * df["hour"] / 24.0)
    df["sin_day"] = np.sin(2 * np.pi * df["day_index"] / 7.0)
    df["cos_day"] = np.cos(2 * np.pi * df["day_index"] / 7.0)
    df["is_weekend_num"] = df["is_weekend"].astype(int)

    # 2. Variables géographiques de base
    numeric_features = [
        "distance_km",
        "free_flow_time_min",
        "sin_hour",
        "cos_hour",
        "sin_day",
        "cos_day",
        "is_weekend_num"
    ]

    # 3. Encodage One-Hot des communes (Origine et Destination)
    categorical_cols = ["commune_orig", "commune_dest"]
    if is_training or encoder is None:
        encoder = OneHotEncoder(sparse_output=False, handle_unknown="ignore")
        cat_encoded = encoder.fit_transform(df[categorical_cols])
    else:
        cat_encoded = encoder.transform(df[categorical_cols])

    cat_feature_names = list(encoder.get_feature_names_out(categorical_cols))

    # Assemblage de la matrice finale
    X_num = df[numeric_features].values
    X = np.hstack([X_num, cat_encoded])
    feature_names = numeric_features + cat_feature_names

    y = df["travel_time_min"].values if "travel_time_min" in df.columns else None

    return X, y, encoder, feature_names
