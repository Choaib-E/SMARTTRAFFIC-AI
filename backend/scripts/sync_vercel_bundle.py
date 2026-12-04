"""
Synchronise les artefacts légers (~4.9 Mo) et modules Python indispensables
dans `backend/vercel_bundle/` pour le déploiement indépendant Vercel (`Root Directory = backend`).
"""

import shutil
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
BUNDLE = REPO_ROOT / "backend" / "vercel_bundle"

FILES_TO_COPY = [
    "machine_learning/__init__.py",
    "machine_learning/features.py",
    "machine_learning/prediction/__init__.py",
    "machine_learning/prediction/predictor.py",
    "machine_learning/risk/__init__.py",
    "machine_learning/risk/accident_risk.py",
    "machine_learning/vision/__init__.py",
    "machine_learning/vision/traffic_cv_analyzer.py",
    "machine_learning/models/traffic_model.joblib",
    "machine_learning/models/metrics.json",
    "machine_learning/models/gnn_benchmark.json",
    "machine_learning/models/shap_global_summary.json",
    "data_engineering/__init__.py",
    "data_engineering/dataset_manager.py",
    "data_engineering/data_quality.py",
    "bigdata/__init__.py",
    "bigdata/kafka/__init__.py",
    "bigdata/kafka/kafka_streaming.py",
    "dataset/datasets_catalog.json",
    "dataset/raw/statistiqes_accidents_2022.xlsx",
    "dataset/raw/statistiqes_accidents_2023.xlsx",
    "dataset/raw/statistiqes_accidents_2024.xlsx",
]

DIRS_TO_COPY = [
    "gtfs-tramway",
    "dataset/analytics",
    "dataset/processed",
]

EXCLUDE_NAMES = {"kafka_events_buffer.jsonl", "__pycache__"}


def sync() -> None:
    if BUNDLE.exists():
        shutil.rmtree(BUNDLE)
    BUNDLE.mkdir(parents=True, exist_ok=True)

    total_bytes = 0
    count = 0

    for rel in FILES_TO_COPY:
        src = REPO_ROOT / rel
        dst = BUNDLE / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        if src.exists():
            shutil.copy2(src, dst)
            total_bytes += dst.stat().st_size
            count += 1
        elif rel.endswith("__init__.py"):
            dst.write_text("", encoding="utf-8")
            count += 1

    for rel_dir in DIRS_TO_COPY:
        src_dir = REPO_ROOT / rel_dir
        dst_dir = BUNDLE / rel_dir
        if not src_dir.exists():
            continue
        for item in src_dir.rglob("*"):
            if any(part in EXCLUDE_NAMES for part in item.parts):
                continue
            rel_sub = item.relative_to(src_dir)
            target = dst_dir / rel_sub
            if item.is_dir():
                target.mkdir(parents=True, exist_ok=True)
            else:
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(item, target)
                total_bytes += target.stat().st_size
                count += 1

    print(f"Synced {count} files into backend/vercel_bundle ({total_bytes / (1024*1024):.2f} MB)")


if __name__ == "__main__":
    sync()
