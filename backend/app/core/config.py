import os
import socket
from pathlib import Path
from typing import List
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent.parent.parent
load_dotenv(ROOT_DIR / ".env")

class Settings:
    PROJECT_NAME: str = "SmartTraffic AI"
    VERSION: str = "1.0.0"
    API_V1_STR: str = "/api"
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")

    # Sécurité & JWT
    JWT_SECRET_KEY: str = os.getenv("JWT_SECRET_KEY", "smarttraffic_super_secret_jwt_key_2026_casablanca")
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "60"))

    @property
    def HAS_CUSTOM_JWT_SECRET(self) -> bool:
        return bool(self.JWT_SECRET_KEY) and self.JWT_SECRET_KEY != "smarttraffic_super_secret_jwt_key_2026_casablanca"

    # MongoDB
    MONGO_ROOT_USERNAME: str = os.getenv("MONGO_ROOT_USERNAME", "smarttraffic_admin")
    MONGO_ROOT_PASSWORD: str = os.getenv("MONGO_ROOT_PASSWORD", "")
    MONGO_DATABASE: str = os.getenv("MONGO_DATABASE", "smarttraffic_db")
    MONGO_HOST_PORT: str = os.getenv("MONGO_HOST_PORT", "27018")
    MONGO_URI_RAW: str = os.getenv("MONGO_URI", "")

    # TomTom API
    TOMTOM_API_KEY: str = os.getenv("TOMTOM_API_KEY", "")

    # CORS (configurable via CORS_ORIGINS env JSON ou liste séparée par virgules)
    CORS_ORIGIN_REGEX: str = os.getenv(
        "CORS_ORIGIN_REGEX",
        r"^https://smarttraffic-ai-frontend(-[a-z0-9-]+)?\.vercel\.app$",
    )

    @property
    def CORS_ORIGINS(self) -> List[str]:
        raw = os.getenv("CORS_ORIGINS", "")
        origins: List[str] = []
        if raw.strip().startswith("["):
            import json
            try:
                parsed = json.loads(raw)
                if isinstance(parsed, list):
                    origins = [str(x).strip().rstrip("/") for x in parsed if str(x).strip()]
            except Exception:
                origins = []
        elif raw.strip():
            origins = [x.strip().rstrip("/") for x in raw.split(",") if x.strip()]

        if not origins:
            origins = [
                "https://smarttraffic-ai-frontend-zeta.vercel.app",
                "http://localhost:3000",
                "http://localhost:5173",
                "http://127.0.0.1:3000",
                "http://127.0.0.1:5173",
            ]
        elif "https://smarttraffic-ai-frontend-zeta.vercel.app" not in origins and self.ENVIRONMENT.lower() != "production":
            origins.append("https://smarttraffic-ai-frontend-zeta.vercel.app")
        return origins

    @property
    def MONGO_URI(self) -> str:
        # Résolution automatique pour environnement local (Windows Host) vs conteneur Docker
        if self.MONGO_URI_RAW:
            if "mongodb:27017" in self.MONGO_URI_RAW:
                try:
                    socket.gethostbyname("mongodb")
                    return self.MONGO_URI_RAW
                except socket.gaierror:
                    return self.MONGO_URI_RAW.replace("mongodb:27017", f"127.0.0.1:{self.MONGO_HOST_PORT}")
            return self.MONGO_URI_RAW
        
        # Construction par défaut
        return f"mongodb://{self.MONGO_ROOT_USERNAME}:{self.MONGO_ROOT_PASSWORD}@127.0.0.1:{self.MONGO_HOST_PORT}/{self.MONGO_DATABASE}?authSource=admin"

settings = Settings()
