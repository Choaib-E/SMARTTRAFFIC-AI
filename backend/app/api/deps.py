from typing import Optional
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from backend.app.core.security import decode_access_token
from backend.app.database.mongodb import get_database

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)

async def get_db():
    return get_database()

async def get_current_user(token: Optional[str] = Depends(oauth2_scheme)):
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
    db = get_database()
    if db is not None:
        user = await db["users"].find_one({"email": email})
        if user:
            user["_id"] = str(user["_id"])
            return user

    # Fallback utilisateur admin par défaut pour développement
    return {
        "_id": "dev_admin_id",
        "email": email,
        "full_name": "Administrateur SmartTraffic",
        "role": "ADMIN",
        "is_active": True
    }

async def get_current_admin(current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Privilèges administrateur requis pour cette ressource",
        )
    return current_user
