from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from backend.app.models.schemas import UserCreate, UserLogin, UserResponse, Token
from backend.app.core.config import settings
from backend.app.core.security import get_password_hash, verify_password, create_access_token
from backend.app.database.mongodb import get_database_dep
from backend.app.api.deps import get_current_user

router = APIRouter(prefix="/auth", tags=["Authentification"])

@router.post("/register", response_model=Token, status_code=status.HTTP_201_CREATED)
async def register(user_in: UserCreate, db = Depends(get_database_dep)):
    """Création d'un nouveau compte utilisateur."""
    if db is not None:
        existing = await db["users"].find_one({"email": user_in.email})
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Un utilisateur avec cette adresse email existe déjà"
            )

        user_doc = {
            "email": user_in.email,
            "hashed_password": get_password_hash(user_in.password),
            "full_name": user_in.full_name,
            "role": "USER",
            "is_active": True,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat()
        }
        res = await db["users"].insert_one(user_doc)
        user_id = str(res.inserted_id)
    elif settings.ENVIRONMENT.lower() == "production":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Base de données utilisateurs indisponible en production"
        )
    else:
        user_id = "mem_user_id_01"

    token = create_access_token(user_in.email)
    user_resp = UserResponse(
        id=user_id,
        email=user_in.email,
        full_name=user_in.full_name,
        role="USER",
        is_active=True
    )
    return Token(access_token=token, token_type="bearer", user=user_resp)

@router.post("/login", response_model=Token)
async def login(credentials: UserLogin, db = Depends(get_database_dep)):
    """Connexion JSON (`email`, `password`) pour obtenir un JWT (`access_token` à coller dans Swagger Authorize)."""
    if db is not None:
        user = await db["users"].find_one({"email": credentials.email})
        if not user or not verify_password(credentials.password, user.get("hashed_password", "")):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Email ou mot de passe incorrect"
            )
        user_id = str(user["_id"])
        full_name = user.get("full_name", credentials.email)
        role = user.get("role", "USER")
        is_active = user.get("is_active", True)
    elif settings.ENVIRONMENT.lower() == "production":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentification indisponible : base de données déconnectée"
        )
    else:
        # Mode démo uniquement en développement local si MongoDB est hors ligne
        user_id = "mem_user_id_01"
        full_name = "Utilisateur Démo"
        role = "USER"
        is_active = True

    token = create_access_token(credentials.email)
    user_resp = UserResponse(
        id=user_id,
        email=credentials.email,
        full_name=full_name,
        role=role,
        is_active=is_active
    )
    return Token(access_token=token, token_type="bearer", user=user_resp)

@router.get("/me", response_model=UserResponse)
async def get_me(current_user: dict = Depends(get_current_user)):
    """Récupère le profil de l'utilisateur actuellement authentifié."""
    return UserResponse(
        id=str(current_user.get("_id", "unknown")),
        email=current_user.get("email", ""),
        full_name=current_user.get("full_name", ""),
        role=current_user.get("role", "USER"),
        is_active=current_user.get("is_active", True)
    )
