from typing import Optional
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from backend.app.core.config import settings
from backend.app.core.security import decode_access_token
from backend.app.database.mongodb import get_database, ensure_mongo_connected

bearer_scheme = HTTPBearer(
    scheme_name="BearerAuth",
    bearerFormat="JWT",
    description="Authentification JWT Bearer : connectez-vous via POST /api/auth/login (JSON) puis collez `access_token`.",
    auto_error=False,
)


async def get_bearer_token(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> Optional[str]:
    if credentials is None or credentials.scheme.lower() != "bearer":
        return None
    token = credentials.credentials.strip()
    return token or None


# Alias rétrocompatible pour les routeurs existants
oauth2_scheme = get_bearer_token

async def get_db():
    return await ensure_mongo_connected()

async def get_current_user(token: Optional[str] = Depends(get_bearer_token)):
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expirée ou jeton d'authentification manquant",
            headers={"WWW-Authenticate": "Bearer"},
        )
    payload = decode_access_token(token)
    if not payload or "sub" not in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Jeton d'authentification invalide",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    email = payload["sub"]
    db = await ensure_mongo_connected()
    if db is None:
        db = get_database()
    if db is not None:
        user = await db["users"].find_one({"email": email})
        if user:
            user["_id"] = str(user["_id"])
            return user
        if settings.ENVIRONMENT.lower() == "production":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Compte utilisateur introuvable",
                headers={"WWW-Authenticate": "Bearer"},
            )
    elif settings.ENVIRONMENT.lower() == "production":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Service d'authentification indisponible",
        )

    # Repli développement uniquement (sans élévation ADMIN automatique)
    return {
        "_id": "dev_user_id",
        "email": email,
        "full_name": "Utilisateur Développement",
        "role": "USER",
        "is_active": True
    }

async def get_current_admin(current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Privilèges administrateur requis pour cette ressource",
        )
    return current_user
