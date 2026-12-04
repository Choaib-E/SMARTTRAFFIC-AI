"""
Résolution centralisée des chemins de données et modules pour exécution locale,
Docker (racine du dépôt) et Vercel Serverless (Root Directory = backend).
"""

import os
import tempfile
from pathlib import Path
from typing import Union

CORE_DIR = Path(__file__).resolve().parent
APP_DIR = CORE_DIR.parent
BACKEND_DIR = APP_DIR.parent
REPO_ROOT = BACKEND_DIR.parent
VERCEL_BUNDLE_DIR = BACKEND_DIR / "vercel_bundle"

IS_VERCEL: bool = os.getenv("VERCEL") == "1" or bool(os.getenv("VERCEL_ENV"))
IS_SERVERLESS: bool = IS_VERCEL or bool(os.getenv("AWS_LAMBDA_FUNCTION_NAME"))


def resolve_project_path(rel_path: Union[str, Path]) -> Path:
    """
    Résout un chemin relatif de données ou artefact ML :
    1) Racine du dépôt si présente (mode local, pytest, Docker)
    2) Bundle embarqué backend/vercel_bundle (mode Vercel Root Directory = backend)
    """
    rel = Path(rel_path)
    repo_candidate = REPO_ROOT / rel
    if repo_candidate.exists():
        return repo_candidate
    bundle_candidate = VERCEL_BUNDLE_DIR / rel
    if bundle_candidate.exists():
        return bundle_candidate
    cwd_candidate = Path.cwd() / rel
    if cwd_candidate.exists():
        return cwd_candidate
    return bundle_candidate if VERCEL_BUNDLE_DIR.exists() else repo_candidate


def resolve_writable_path(rel_path: Union[str, Path]) -> Path:
    """
    Retourne un chemin inscriptible (Vercel Serverless monte /var/task en lecture seule,
    seul /tmp est inscriptible).
    """
    rel = Path(rel_path)
    if not IS_SERVERLESS:
        target = REPO_ROOT / rel
        try:
            target.parent.mkdir(parents=True, exist_ok=True)
            if os.access(target.parent, os.W_OK):
                return target
        except OSError:
            pass
    tmp_base = Path(os.getenv("SMARTTRAFFIC_TMP_DIR", tempfile.gettempdir())) / "smarttraffic_ai"
    tmp_target = tmp_base / rel
    tmp_target.parent.mkdir(parents=True, exist_ok=True)
    return tmp_target
