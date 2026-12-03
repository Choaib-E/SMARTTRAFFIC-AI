from typing import List, Dict, Any, Optional
from fastapi import APIRouter, Depends, Query
from backend.app.services.geocoding_service import get_geocoding_service, GeocodingService

router = APIRouter(prefix="/geocoding", tags=["Géocodage & Recherche d'adresses"])

@router.get("/search")
async def search_locations(
    q: str = Query(..., min_length=2, description="Adresse, ville, lieu ou quartier à rechercher"),
    limit: int = Query(5, ge=1, le=10),
    service: GeocodingService = Depends(get_geocoding_service)
):
    """
    Recherche mondiale d'adresses et de lieux d'intérêt avec autocomplétion Photon (OSM).
    """
    return await service.search_address(query=q, limit=limit)

@router.get("/reverse")
async def reverse_coordinates(
    lat: float = Query(...),
    lon: float = Query(...),
    service: GeocodingService = Depends(get_geocoding_service)
):
    """
    Convertit des coordonnées GPS latitude/longitude en adresse textuelle.
    """
    return await service.reverse_geocode(lat=lat, lon=lon)

@router.get("/nearby")
async def get_nearby_amenities(
    lat: float = Query(...),
    lon: float = Query(...),
    category: str = Query("fuel", description="fuel, parking, hospital, pharmacy, restaurant, transit"),
    limit: int = Query(8, ge=1, le=20),
    service: GeocodingService = Depends(get_geocoding_service)
):
    """
    Découvre les points d'intérêt et services vérifiés à proximité de la position GPS de l'utilisateur.
    """
    return await service.get_nearby_places(lat=lat, lon=lon, category=category, limit=limit)
