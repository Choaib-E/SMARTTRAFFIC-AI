"""
Point d'entrée ASGI Vercel Serverless pour SmartTraffic AI Backend (Root Directory = backend).
"""

import sys
from pathlib import Path

_BACKEND_DIR = Path(__file__).resolve().parent
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from bootstrap import setup_paths  # noqa: E402

setup_paths()

from backend.app.main import app  # noqa: E402, F401

