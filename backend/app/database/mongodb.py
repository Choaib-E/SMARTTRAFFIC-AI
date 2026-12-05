import asyncio
import logging
import time
from typing import Optional
from motor.motor_asyncio import AsyncIOMotorClient
from backend.app.core.config import settings
from backend.app.core.paths import IS_SERVERLESS

logger = logging.getLogger("smarttraffic.db")


class MongoDB:
    client: Optional[AsyncIOMotorClient] = None
    db = None
    last_attempt_ts: float = 0.0
    lock: Optional[asyncio.Lock] = None


db_context = MongoDB()
_RETRY_COOLDOWN_SEC = 10.0


def _get_lock() -> asyncio.Lock:
    if db_context.lock is None:
        db_context.lock = asyncio.Lock()
    return db_context.lock


async def connect_to_mongo():
    """Établit ou réutilise la connexion singleton MongoDB / MongoDB Atlas (TLS)."""
    if db_context.db is not None and db_context.client is not None:
        return db_context.db

    now = time.monotonic()
    if db_context.last_attempt_ts and (now - db_context.last_attempt_ts) < _RETRY_COOLDOWN_SEC and db_context.db is None:
        return None

    async with _get_lock():
        if db_context.db is not None and db_context.client is not None:
            return db_context.db

        db_context.last_attempt_ts = time.monotonic()
        logger.info("Connexion à MongoDB...")
        try:
            client_kwargs = {
                "serverSelectionTimeoutMS": 5000,
                "connectTimeoutMS": 5000,
                "socketTimeoutMS": 10000,
                "maxPoolSize": 10 if IS_SERVERLESS else 50,
                "minPoolSize": 0 if IS_SERVERLESS else 5,
            }
            uri = settings.MONGO_URI
            if uri.startswith("mongodb+srv://") or "tls=true" in uri.lower() or "ssl=true" in uri.lower():
                try:
                    import certifi
                    client_kwargs["tlsCAFile"] = certifi.where()
                except ImportError:
                    pass
            if db_context.client is None:
                db_context.client = AsyncIOMotorClient(uri, **client_kwargs)
            await db_context.client.admin.command("ping")
            db_context.db = db_context.client[settings.MONGO_DATABASE]
            logger.info(f"Connecté avec succès à MongoDB ({settings.MONGO_DATABASE}) !")
        except Exception as e:
            logger.warning(f"Connexion MongoDB différée ou indisponible : {e}")
            db_context.db = None
        return db_context.db


async def ensure_mongo_connected():
    """Assure la connexion paresseuse sur les instances Serverless chaudes ou froides."""
    if db_context.db is not None:
        return db_context.db
    return await connect_to_mongo()


async def close_mongo_connection():
    logger.info("Fermeture de la connexion MongoDB...")
    if db_context.client is not None:
        db_context.client.close()
        db_context.client = None
        db_context.db = None
        logger.info("Connexion MongoDB fermée.")


def get_database():
    return db_context.db


async def get_database_dep():
    """Dépendance FastAPI assurant une connexion Atlas prête même sans ASGI lifespan."""
    return await ensure_mongo_connected()
