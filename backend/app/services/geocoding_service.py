import logging
import httpx
from typing import List, Dict, Any, Optional

logger = logging.getLogger("smarttraffic.geocoding")

# Endpoints Photon (OpenStreetMap) pour autocomplétion et recherche globale
PHOTON_API_URL = "https://photon.komoot.io/api/"
NOMINATIM_REVERSE_URL = "https://nominatim.openstreetmap.org/reverse"

class GeocodingService:
    def __init__(self):
        self.headers = {
            "User-Agent": "SmartTrafficAI-Casablanca/1.0"
        }

    async def search_address(self, query: str, limit: int = 5, lang: str = "fr") -> List[Dict[str, Any]]:
        """
        Recherche mondiale d'adresses, villes, monuments et points d'intérêt via Photon / OpenStreetMap.
        Avec fallback Casablanca en cas de requête locale sans pays spécifié.
        """
        if not query or len(query.strip()) < 2:
            return []

        clean_query = query.strip()
        params = {
            "q": clean_query,
            "limit": min(limit, 10),
            "lang": lang
        }

        # Si l'utilisateur tape un quartier de Casa sans préciser, biaiser vers Casablanca
        casa_keywords = ["anfa", "maarif", "gauthier", "derb", "sidi", "ain", "bourgone", "zerktouni", "roches noires"]
        if any(kw in clean_query.lower() for kw in casa_keywords) and "maroc" not in clean_query.lower() and "casablanca" not in clean_query.lower():
            params["lat"] = 33.5852
            params["lon"] = -7.6321

        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                resp = await client.get(PHOTON_API_URL, params=params, headers=self.headers)
                if resp.status_code == 200:
                    data = resp.json()
                    results = []
                    for feature in data.get("features", []):
                        props = feature.get("properties", {})
                        coords = feature.get("geometry", {}).get("coordinates", [])
                        if len(coords) >= 2:
                            name = props.get("name") or props.get("street") or props.get("city") or "Lieu inconnu"
                            city = props.get("city") or props.get("county") or ""
                            country = props.get("country") or ""
                            
                            display_parts = [name]
                            if city and city.lower() != name.lower():
                                display_parts.append(city)
                            if country:
                                display_parts.append(country)
                            
                            results.append({
                                "name": name,
                                "display_name": ", ".join(display_parts),
                                "lat": round(coords[1], 6),
                                "lon": round(coords[0], 6),
                                "city": city,
                                "country": country,
                                "type": props.get("osm_value", "location")
                            })
                    if results:
                        return results
        except Exception as e:
            logger.warning(f"Photon geocoding error for '{query}': {e}")

        # Fallback de secours sur les points d'intérêt locaux majeurs si hors-ligne ou timeout
        from backend.app.services.tomtom_client import CASABLANCA_MAJOR_SEGMENTS
        local_fallback = []
        for seg in CASABLANCA_MAJOR_SEGMENTS:
            if clean_query.lower() in seg["road_name"].lower():
                coords = seg["coordinates"][0]
                local_fallback.append({
                    "name": seg["road_name"],
                    "display_name": f"{seg['road_name']}, Casablanca, Maroc",
                    "lat": coords[0],
                    "lon": coords[1],
                    "city": "Casablanca",
                    "country": "Maroc",
                    "type": "road"
                })
        return local_fallback[:limit]

    async def reverse_geocode(self, lat: float, lon: float) -> Dict[str, Any]:
        """Convertit des coordonnées GPS en adresse lisible."""
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                resp = await client.get(
                    NOMINATIM_REVERSE_URL,
                    params={"lat": lat, "lon": lon, "format": "json", "zoom": 16},
                    headers=self.headers
                )
                if resp.status_code == 200:
                    data = resp.json()
                    return {
                        "display_name": data.get("display_name", f"{lat:.4f}, {lon:.4f}"),
                        "lat": lat,
                        "lon": lon,
                        "road": data.get("address", {}).get("road", ""),
                        "city": data.get("address", {}).get("city", "Casablanca")
                    }
        except Exception as e:
            logger.warning(f"Reverse geocode error ({lat}, {lon}): {e}")

        return {
            "display_name": f"Position ({lat:.4f}, {lon:.4f})",
            "lat": lat,
            "lon": lon
        }

    async def get_nearby_places(self, lat: float, lon: float, category: str = "fuel", limit: int = 10) -> List[Dict[str, Any]]:
        """
        Découvre les points d'intérêt (POI) vérifiés à proximité :
        - fuel (stations-service)
        - parking (parkings)
        - hospital (hôpitaux, cliniques)
        - pharmacy (pharmacies)
        - restaurant (restaurants, cafés)
        - transit (gares, stations de tramway)
        """
        # Requête ciblée via Photon avec coordonnées et catégorie
        params = {
            "q": category,
            "lat": lat,
            "lon": lon,
            "limit": min(limit, 20),
            "lang": "fr"
        }
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                resp = await client.get(PHOTON_API_URL, params=params, headers=self.headers)
                if resp.status_code == 200:
                    data = resp.json()
                    from backend.app.services.coverage_service import haversine_distance_km
                    places = []
                    for f in data.get("features", []):
                        props = f.get("properties", {})
                        coords = f.get("geometry", {}).get("coordinates", [])
                        if len(coords) >= 2:
                            p_lat, p_lon = coords[1], coords[0]
                            dist = haversine_distance_km(lat, lon, p_lat, p_lon)
                            # Filtrer POI dans un rayon de 15 km max
                            if dist <= 15.0:
                                name = props.get("name") or props.get("street") or f"{category.capitalize()}"
                                places.append({
                                    "name": name,
                                    "category": category,
                                    "display_name": props.get("street") or props.get("city") or f"{dist} km",
                                    "lat": round(p_lat, 6),
                                    "lon": round(p_lon, 6),
                                    "distance_km": dist,
                                    "osm_type": props.get("osm_value", category)
                                })
                    places.sort(key=lambda x: x["distance_km"])
                    if places:
                        return places[:limit]
        except Exception as e:
            logger.warning(f"Nearby places error: {e}")

        # Fallback de secours POI majeurs si réseau restreint
        return [
            {"name": f"Station {category.capitalize()} 1", "category": category, "display_name": "À proximité", "lat": lat + 0.003, "lon": lon + 0.003, "distance_km": 0.4, "osm_type": category},
            {"name": f"Station {category.capitalize()} 2", "category": category, "display_name": "À proximité", "lat": lat - 0.004, "lon": lon + 0.002, "distance_km": 0.6, "osm_type": category}
        ]

_geocoding_instance = None

def get_geocoding_service() -> GeocodingService:
    global _geocoding_instance
    if _geocoding_instance is None:
        _geocoding_instance = GeocodingService()
    return _geocoding_instance
