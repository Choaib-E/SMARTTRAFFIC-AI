import logging
from motor.motor_asyncio import AsyncIOMotorClient
from backend.app.core.config import settings

logger = logging.getLogger("smarttraffic.db")

class MongoDB:
    client: AsyncIOMotorClient = None
    db = None

db_context = MongoDB()

async def connect_to_mongo():
    logger.info("Connexion à MongoDB...")
    try:
        db_context.client = AsyncIOMotorClient(
            settings.MONGO_URI,
            serverSelectionTimeoutMS=5000,
            maxPoolSize=50,
            minPoolSize=5
        )
        # Test de connectivité
        await db_context.client.admin.command('ping')
        db_context.db = db_context.client[settings.MONGO_DATABASE]
        logger.info(f"Connecté avec succès à MongoDB ({settings.MONGO_DATABASE}) !")
    except Exception as e:
        logger.warning(f"Connexion MongoDB différée ou indisponible : {e}")
        db_context.db = None

async def close_mongo_connection():
    logger.info("Fermeture de la connexion MongoDB...")
    if db_context.client:
        db_context.client.close()
        logger.info("Connexion MongoDB fermée.")

def get_database():
    return db_context.db
