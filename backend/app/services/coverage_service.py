import math
import logging
from typing import Tuple, List, Dict, Any, Optional

logger = logging.getLogger("smarttraffic.coverage")

# Bounding box métropolitaine de Casablanca (Couverture complète Grand Casablanca)
# De Mohammedia / Tit Mellil à Dar Bouazza / Had Soualem, et de l'Océan à Nouaceur / Bouskoura
CASA_BBOX = {
    "min_lat": 33.40,
    "max_lat": 33.72,
    "min_lon": -7.78,
    "max_lon": -7.35
}

def is_point_in_casablanca(lat: float, lon: float) -> bool:
    """Vérifie si un point GPS se situe dans la zone de couverture SmartTraffic Casablanca."""
    return (
        CASA_BBOX["min_lat"] <= lat <= CASA_BBOX["max_lat"] and
        CASA_BBOX["min_lon"] <= lon <= CASA_BBOX["max_lon"]
    )

def is_route_in_casablanca(orig_lat: float, orig_lon: float, dest_lat: float, dest_lon: float) -> bool:
    """Vérifie si l'origine ET la destination sont dans la zone métropolitaine de Casablanca."""
    return is_point_in_casablanca(orig_lat, orig_lon) and is_point_in_casablanca(dest_lat, dest_lon)

def haversine_distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Distance géodésique à vol d'oiseau entre deux coordonnées en kilomètres."""
    R = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (math.sin(dlat / 2) ** 2 +
         math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2)
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return round(R * c, 2)
