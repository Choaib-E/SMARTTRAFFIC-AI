"""
Bootstrap d'importation universel :
Permet à `from backend.app...`, `from machine_learning...`, `from bigdata...` et
`from data_engineering...` de fonctionner aussi bien depuis la racine du dépôt
que lorsque Vercel déploie avec Root Directory = `backend`.
"""

import importlib.util
import sys
import types
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
REPO_ROOT = BACKEND_DIR.parent
VERCEL_BUNDLE_DIR = BACKEND_DIR / "vercel_bundle"


def setup_paths() -> None:
    if str(BACKEND_DIR) not in sys.path:
        sys.path.insert(0, str(BACKEND_DIR))

    # Si l'application s'exécute depuis la racine du dépôt, REPO_ROOT est importable.
    if (REPO_ROOT / "backend" / "app").exists():
        if str(REPO_ROOT) not in sys.path:
            sys.path.insert(0, str(REPO_ROOT))
    else:
        # Mode Vercel Serverless (Root Directory = backend) : alias virtuel `backend` -> BACKEND_DIR
        if "backend" not in sys.modules:
            pkg = types.ModuleType("backend")
            pkg.__path__ = [str(BACKEND_DIR)]
            pkg.__file__ = str(BACKEND_DIR / "__init__.py")
            sys.modules["backend"] = pkg

    # Assurer l'accès aux modules Python partagés (machine_learning, bigdata, data_engineering)
    if (REPO_ROOT / "machine_learning").exists():
        if str(REPO_ROOT) not in sys.path:
            sys.path.insert(0, str(REPO_ROOT))
    elif VERCEL_BUNDLE_DIR.exists():
        if str(VERCEL_BUNDLE_DIR) not in sys.path:
            sys.path.insert(0, str(VERCEL_BUNDLE_DIR))

    # Fallback supplémentaire si un module manque hors repo root
    if importlib.util.find_spec("machine_learning") is None and VERCEL_BUNDLE_DIR.exists():
        if str(VERCEL_BUNDLE_DIR) not in sys.path:
            sys.path.insert(0, str(VERCEL_BUNDLE_DIR))
