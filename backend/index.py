"""
Point d'entrée ASGI Vercel Serverless pour SmartTraffic AI Backend (Root Directory = backend).
"""

from bootstrap import setup_paths

setup_paths()

from backend.app.main import app  # noqa: E402, F401
