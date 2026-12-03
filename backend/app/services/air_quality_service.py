"""
SmartTraffic AI — Service Qualité de l'Air Réelle (Open-Meteo Air Quality API)
Récupère PM2.5, PM10, NO2, O3 et CO mesurés/modélisés sur Casablanca via Open-Meteo
avec mise en cache 15 minutes et traçabilité stricte (aucune donnée fictive si hors ligne).
"""

import time
import logging
from datetime import datetime, timezone
from typing import Dict, Any, Optional
import httpx

logger = logging.getLogger("smarttraffic.air_quality")

OPEN_METEO_AQ_URL = (
    "https://air-quality-api.open-meteo.com/v1/air-quality"
    "?latitude=33.5731&longitude=-7.5898"
    "&current=pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,ozone,european_aqi"
    "&hourly=pm10,pm2_5,nitrogen_dioxide,ozone&forecast_days=1&timezone=Africa%2FCasablanca"
)


class AirQualityService:
    def __init__(self):
        self._cache: Optional[Dict[str, Any]] = None
        self._cache_ts: float = 0.0
        self._ttl_sec = 900

    async def get_casablanca_air_quality(self) -> Dict[str, Any]:
        now = time.time()
        if self._cache and (now - self._cache_ts) < self._ttl_sec:
            return self._cache

        try:
            async with httpx.AsyncClient(timeout=6.0) as client:
                resp = await client.get(OPEN_METEO_AQ_URL)
                resp.raise_for_status()
                raw = resp.json()

            curr = raw.get("current", {})
            aqi = curr.get("european_aqi")
            aqi_label = "Inconnu"
            if isinstance(aqi, (int, float)):
                if aqi <= 20:
                    aqi_label = "Bon"
                elif aqi <= 40:
                    aqi_label = "Correct"
                elif aqi <= 60:
                    aqi_label = "Modéré"
                elif aqi <= 80:
                    aqi_label = "Médiocre"
                else:
                    aqi_label = "Mauvais"

            hourly_raw = raw.get("hourly", {})
            times = hourly_raw.get("time", [])
            pm25_arr = hourly_raw.get("pm2_5", [])
            pm10_arr = hourly_raw.get("pm10", [])
            no2_arr = hourly_raw.get("nitrogen_dioxide", [])
            o3_arr = hourly_raw.get("ozone", [])

            hourly = []
            for i in range(min(24, len(times))):
                hourly.append({
                    "time": times[i][-5:] if len(times[i]) >= 5 else times[i],
                    "pm2_5": pm25_arr[i] if i < len(pm25_arr) else None,
                    "pm10": pm10_arr[i] if i < len(pm10_arr) else None,
                    "no2": no2_arr[i] if i < len(no2_arr) else None,
                    "o3": o3_arr[i] if i < len(o3_arr) else None,
                })

            result = {
                "city": "Casablanca",
                "latitude": 33.5731,
                "longitude": -7.5898,
                "source": "Open-Meteo Air Quality API (CAMS Copernicus)",
                "source_type": "LIVE",
                "measured_at": curr.get("time") or datetime.now(timezone.utc).isoformat(),
                "european_aqi": aqi,
                "aqi_label": aqi_label,
                "pollutants": {
                    "pm2_5": curr.get("pm2_5"),
                    "pm10": curr.get("pm10"),
                    "no2": curr.get("nitrogen_dioxide"),
                    "o3": curr.get("ozone"),
                    "co": curr.get("carbon_monoxide")
                },
                "units": {"pm2_5": "µg/m³", "pm10": "µg/m³", "no2": "µg/m³", "o3": "µg/m³", "co": "µg/m³"},
                "hourly_24h": hourly,
                "disclaimer": "Données issues du modèle atmosphérique Copernicus CAMS via Open-Meteo (pas une station locale de mesure directe)."
            }
            self._cache = result
            self._cache_ts = now
            return result
        except Exception as e:
            logger.warning(f"Open-Meteo Air Quality indisponible : {e}")
            return {
                "city": "Casablanca",
                "source": "Open-Meteo Air Quality API",
                "source_type": "UNAVAILABLE",
                "measured_at": datetime.now(timezone.utc).isoformat(),
                "european_aqi": None,
                "aqi_label": "Indisponible",
                "pollutants": {"pm2_5": None, "pm10": None, "no2": None, "o3": None, "co": None},
                "hourly_24h": [],
                "disclaimer": "Service Open-Meteo Air Quality temporairement injoignable. Aucune valeur fictive générée."
            }


_aq_service: Optional[AirQualityService] = None

def get_air_quality_service() -> AirQualityService:
    global _aq_service
    if _aq_service is None:
        _aq_service = AirQualityService()
    return _aq_service
