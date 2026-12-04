#!/usr/bin/env python3
"""
SmartTraffic AI — Automated Dataset Manager & Governance Registry
Gère le catalogue officiel des datasets (Waze Casablanca, OSM Maroc, NARSA Accidents,
Open-Meteo, CasaTransport GTFS, et benchmarks internationaux opt-in NYC Taxi / METR-LA).
Fournit vérification HTTP, reprise de téléchargement (Range), contrôle disque,
calcul SHA-256, décompression et journalisation structurée.
"""

import hashlib
import json
import logging
import shutil
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Any, List, Optional
import httpx

logger = logging.getLogger("smarttraffic.dataset_manager")

try:
    from backend.app.core.paths import (
        resolve_project_path as _resolve_path,
        resolve_writable_path as _resolve_writable,
    )
except Exception:
    _resolve_path = lambda p: Path(p)
    _resolve_writable = lambda p: Path(p)

CATALOG_PATH = _resolve_path("dataset/datasets_catalog.json")
RAW_DIR = _resolve_path("dataset/raw")

DEFAULT_DATASETS: List[Dict[str, Any]] = [
    {
        "id": "waze_casablanca",
        "name": "Waze Historical Traffic Casablanca (22 Communes)",
        "source": "Mendeley Data",
        "url": "https://data.mendeley.com/datasets/8hj76bpzpv/1",
        "license": "CC BY 4.0",
        "format": "XLSX -> Parquet Snappy",
        "local_path": "dataset/raw/Dataset for traffic analysis in Casablanca, Morocco/Dataset for traffic analysis in Casablanca, Morocco/Dataset for traffic analysis in Casablanca, Morocco.xlsx",
        "processed_path": "dataset/processed/traffic",
        "description": "73 920 profils horaires historiques (440 trajectoires × 24h × 7 jours) sur 22 communes du Grand Casablanca.",
        "model_usage": "Entraînement & Validation HistGradientBoosting / RandomForest / Ridge + KPI Analytiques",
        "auto_download": False,
        "scope": "CASABLANCA_PRODUCTION"
    },
    {
        "id": "osm_morocco_pbf",
        "name": "OpenStreetMap Maroc (Geofabrik PBF)",
        "source": "Geofabrik / OpenStreetMap Contributors",
        "url": "https://download.geofabrik.de/africa/morocco-latest.osm.pbf",
        "license": "ODbL 1.0",
        "format": "OSM PBF -> JSON / Graphe Routier",
        "local_path": "dataset/raw/morocco-261126.osm.pbf",
        "processed_path": "dataset/processed/osm_casablanca_layers.json",
        "description": "Réseau routier complet du Maroc extrait localement sur Casablanca (autoroutes, artères, parkings, gares ONCF, carrefours).",
        "model_usage": "Cartographie SIG, Graphe GNN, Smart Parking, Accessibilité & Routage d'urgence",
        "auto_download": True,
        "scope": "CASABLANCA_PRODUCTION"
    },
    {
        "id": "narsa_accidents",
        "name": "Statistiques Nationales Accidents Routiers (2022-2024)",
        "source": "data.gov.ma / NARSA",
        "url": "https://data.gov.ma/data/fr/group/securite-routiere",
        "license": "Open Data Maroc",
        "format": "XLSX",
        "local_path": "dataset/raw/statistiqes_accidents_2024.xlsx",
        "processed_path": "dataset/raw/statistiqes_accidents_2024.xlsx",
        "description": "Bilans annuels agrégés nationaux 2022-2024 (sans coordonnées GPS ni granularité segment).",
        "model_usage": "Indicateurs macro de sécurité routière & contexte analytique (non géolocalisé)",
        "auto_download": False,
        "scope": "NATIONAL_MACRO"
    },
    {
        "id": "open_meteo_casablanca",
        "name": "Historique Météo Casablanca 2024",
        "source": "Open-Meteo Historical Weather API",
        "url": "https://archive-api.open-meteo.com/v1/archive?latitude=33.57&longitude=-7.58&start_date=2024-01-01&end_date=2024-12-31&hourly=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m",
        "license": "CC BY 4.0",
        "format": "CSV -> Parquet",
        "local_path": "dataset/raw/open-meteo-33.57N7.58W44m.csv",
        "processed_path": "dataset/processed/weather/weather_2024.parquet",
        "description": "8 784 observations horaires météorologiques 2024 sur Casablanca (0 valeur manquante).",
        "model_usage": "Corrélation météo / trafic, module Climatologie & Risque Routier",
        "auto_download": True,
        "scope": "CASABLANCA_PRODUCTION"
    },
    {
        "id": "casatransport_gtfs",
        "name": "CasaTransport GTFS Officiel (Tramway T1-T4 & Busway BW1-BW2)",
        "source": "SpaghettDev / CasaTransport GTFS",
        "url": "https://github.com/SpaghettDev/CasaTransport-GTFS/archive/refs/heads/main.zip",
        "license": "Open Data Transit",
        "format": "GTFS TXT -> Parquet",
        "local_path": "dataset/raw/gtfs-tramway/stops.txt",
        "processed_path": "dataset/processed/gtfs/stops.parquet",
        "description": "6 lignes (T1..T4, BW1..BW2), 154 stations, 4 333 points shapes et fréquences théoriques planifiées.",
        "model_usage": "Cartographie GTFS, Routage Multimodal P+R & Analyse d'accessibilité transport",
        "auto_download": True,
        "scope": "CASABLANCA_PRODUCTION"
    },
    {
        "id": "nyc_tlc_benchmark",
        "name": "NYC TLC Trip Record Data (Benchmark Architecture)",
        "source": "NYC Taxi & Limousine Commission",
        "url": "https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page",
        "license": "NYC Open Data",
        "format": "Parquet",
        "local_path": "dataset/raw/benchmarks/nyc_tlc_sample.parquet",
        "processed_path": "",
        "description": "Dataset international de référence (téléchargement sélectif manuel uniquement — jamais mélangé aux données Casablanca).",
        "model_usage": "Benchmark expérimental de scalabilité Spark / Parquet uniquement",
        "auto_download": False,
        "scope": "BENCHMARK_ONLY"
    },
    {
        "id": "metr_la_pems_bay",
        "name": "METR-LA & PEMS-BAY (Benchmark GNN Spatio-Temporel)",
        "source": "DCRNN / Li et al.",
        "url": "https://github.com/liyaguang/DCRNN",
        "license": "MIT / Academic",
        "format": "HDF5 / Pickle",
        "local_path": "dataset/raw/benchmarks/metr_la_info.json",
        "processed_path": "",
        "description": "Jeux de référence pour architecture ST-GCN / DCRNN (téléchargement sélectif — jamais entraîné en tant que modèle Maroc).",
        "model_usage": "Validation expérimentale d'architecture Graph Neural Network",
        "auto_download": False,
        "scope": "BENCHMARK_ONLY"
    }
]


def compute_sha256(file_path: Path, chunk_size: int = 1024 * 1024) -> str:
    h = hashlib.sha256()
    with open(file_path, "rb") as f:
        while True:
            chunk = f.read(chunk_size)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()


def verify_and_build_catalog(compute_hashes: bool = True) -> Dict[str, Any]:
    """Vérifie la présence locale, la taille, l'espace disque et le checksum de chaque dataset."""
    total, used, free = shutil.disk_usage(".")
    entries = []
    for ds in DEFAULT_DATASETS:
        entry = dict(ds)
        p = _resolve_path(ds["local_path"])
        proc = _resolve_path(ds["processed_path"]) if ds.get("processed_path") else None

        if p.exists():
            size_bytes = p.stat().st_size
            entry["download_status"] = "AVAILABLE_LOCAL"
            entry["size_bytes"] = size_bytes
            entry["size_mb"] = round(size_bytes / (1024 * 1024), 2)
            entry["collected_at"] = datetime.fromtimestamp(p.stat().st_mtime, tz=timezone.utc).isoformat()
            if compute_hashes and size_bytes < 300 * 1024 * 1024:
                entry["sha256"] = compute_sha256(p)
            else:
                entry["sha256"] = "SKIPPED_LARGE_FILE" if size_bytes >= 300 * 1024 * 1024 else None
        else:
            entry["download_status"] = "NOT_DOWNLOADED_OPT_IN" if ds["scope"] == "BENCHMARK_ONLY" else "MISSING"
            entry["size_bytes"] = 0
            entry["size_mb"] = 0.0
            entry["collected_at"] = None
            entry["sha256"] = None

        entry["validation_status"] = "VALIDATED_PROCESSED" if (proc and proc.exists()) else (
            "RAW_ONLY" if p.exists() else "PENDING"
        )
        entries.append(entry)

    catalog = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "disk_free_gb": round(free / (1024 ** 3), 2),
        "datasets_count": len(entries),
        "datasets": entries
    }
    out_catalog = _resolve_writable("dataset/datasets_catalog.json")
    out_catalog.parent.mkdir(parents=True, exist_ok=True)
    with open(out_catalog, "w", encoding="utf-8") as f:
        json.dump(catalog, f, indent=2, ensure_ascii=False)
    return catalog


async def selective_download_dataset(dataset_id: str, min_free_gb: float = 2.0) -> Dict[str, Any]:
    """
    Téléchargement sélectif avec vérification d'espace disque, reprise partielle HTTP Range,
    contrôle de doublons et décompression automatique si archive ZIP.
    """
    _, _, free = shutil.disk_usage(".")
    free_gb = free / (1024 ** 3)
    if free_gb < min_free_gb:
        raise RuntimeError(f"Espace disque insuffisant ({free_gb:.2f} Go < {min_free_gb} Go requis).")

    target = next((d for d in DEFAULT_DATASETS if d["id"] == dataset_id), None)
    if not target:
        raise KeyError(f"Dataset '{dataset_id}' inconnu dans le registre.")

    dest_path = Path(target["local_path"])
    if dest_path.exists() and dest_path.stat().st_size > 0:
        return {
            "status": "ALREADY_EXISTS",
            "dataset_id": dataset_id,
            "path": str(dest_path),
            "size_bytes": dest_path.stat().st_size,
            "sha256": compute_sha256(dest_path) if dest_path.stat().st_size < 300 * 1024 * 1024 else "LARGE_FILE"
        }

    url = target["url"]
    if url.endswith(".html") or "mendeley.com" in url or "tlc-trip-record-data.page" in url or url.endswith("DCRNN"):
        return {
            "status": "PORTAL_MANUAL_URL",
            "dataset_id": dataset_id,
            "message": f"Cette source est une page portail nécessitant un téléchargement sélectif : {url}"
        }

    dest_path.parent.mkdir(parents=True, exist_ok=True)
    part_path = Path(str(dest_path) + ".part")
    existing_bytes = part_path.stat().st_size if part_path.exists() else 0
    headers = {"Range": f"bytes={existing_bytes}-"} if existing_bytes > 0 else {}

    async with httpx.AsyncClient(timeout=60.0, follow_redirects=True) as client:
        async with client.stream("GET", url, headers=headers) as resp:
            if resp.status_code not in (200, 206):
                raise RuntimeError(f"Échec HTTP {resp.status_code} lors du téléchargement de {dataset_id}")
            mode = "ab" if resp.status_code == 206 and existing_bytes > 0 else "wb"
            with open(part_path, mode) as f:
                async for chunk in resp.aiter_bytes(chunk_size=1024 * 64):
                    f.write(chunk)

    part_path.replace(dest_path)

    # Décompression automatique si archive ZIP
    if dest_path.suffix.lower() == ".zip":
        extract_dir = dest_path.parent
        with zipfile.ZipFile(dest_path, "r") as zf:
            zf.extractall(extract_dir)

    catalog = verify_and_build_catalog(compute_hashes=True)
    return {
        "status": "DOWNLOADED_AND_VERIFIED",
        "dataset_id": dataset_id,
        "path": str(dest_path),
        "size_bytes": dest_path.stat().st_size,
        "catalog_updated_at": catalog["generated_at"]
    }


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    cat = verify_and_build_catalog(compute_hashes=True)
    print(f"Catalogue généré : {cat['datasets_count']} datasets, disque libre {cat['disk_free_gb']} Go")
    for d in cat["datasets"]:
        print(f" - {d['id']}: {d['download_status']} | {d['validation_status']} | {d['size_mb']} Mo")
