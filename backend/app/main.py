import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from backend.app.core.config import settings
from backend.app.core.paths import IS_SERVERLESS
from backend.app.database.mongodb import connect_to_mongo, close_mongo_connection
from backend.app.api.v1.routers import auth, traffic, predictions, routes, weather, analytics, admin, geocoding, smart_city

# Configuration du logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("smarttraffic.main")

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Démarrage
    logger.info("Démarrage de la plateforme SmartTraffic AI Backend...")
    if settings.ENVIRONMENT.lower() == "production" and not settings.HAS_CUSTOM_JWT_SECRET:
        logger.critical(
            "SECURITE CRITIQUE: JWT_SECRET_KEY utilise la valeur par défaut en environnement production !"
        )
    await connect_to_mongo()
    yield
    # Arrêt
    logger.info("Arrêt de la plateforme SmartTraffic AI Backend...")
    await close_mongo_connection()

app = FastAPI(
    title=settings.PROJECT_NAME,
    description="Plateforme intelligente de surveillance, d'analyse et de prédiction du trafic routier à Casablanca, Maroc.",
    version=settings.VERSION,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    swagger_ui_parameters={"persistAuthorization": True},
    lifespan=lifespan
)

# Configuration CORS & en-têtes de sécurité HTTP
cors_kwargs = {
    "allow_origins": settings.CORS_ORIGINS,
    "allow_credentials": True,
    "allow_methods": ["*"],
    "allow_headers": ["*"],
}
if settings.CORS_ORIGIN_REGEX.strip():
    cors_kwargs["allow_origin_regex"] = settings.CORS_ORIGIN_REGEX.strip()

app.add_middleware(CORSMiddleware, **cors_kwargs)


@app.middleware("http")
async def add_security_headers(request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    if settings.ENVIRONMENT.lower() == "production":
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    return response

# Enregistrement des routeurs
app.include_router(auth.router, prefix=settings.API_V1_STR)
app.include_router(traffic.router, prefix=settings.API_V1_STR)
app.include_router(predictions.router, prefix=settings.API_V1_STR)
app.include_router(routes.router, prefix=settings.API_V1_STR)
app.include_router(weather.router, prefix=settings.API_V1_STR)
app.include_router(analytics.router, prefix=settings.API_V1_STR)
app.include_router(admin.router, prefix=settings.API_V1_STR)
app.include_router(geocoding.router, prefix=settings.API_V1_STR)
app.include_router(smart_city.router, prefix=settings.API_V1_STR)

@app.get("/", tags=["Racine"])
async def root():
    return {
        "title": settings.PROJECT_NAME,
        "description": "SmartTraffic AI — Surveillance, Analyse et Prédiction du Trafic à Casablanca",
        "version": settings.VERSION,
        "documentation": "/docs",
        "status": "OPERATIONAL"
    }

@app.get("/api/health", tags=["Santé"])
@app.get(f"{settings.API_V1_STR}/health", tags=["Santé"])
async def health_check():
    return {
        "status": "ok",
        "backend": "online",
        "service": "SmartTraffic AI Backend",
        "version": settings.VERSION,
        "deployment_mode": "vercel_serverless" if IS_SERVERLESS else "asgi_server",
        "city": "Casablanca, Maroc"
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.app.main:app", host="0.0.0.0", port=8000, reload=True)
