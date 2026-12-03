import time
import httpx
import pandas as pd
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Any, Optional

WEATHER_PARQUET = Path("dataset/processed/weather/weather_2024.parquet")

class WeatherService:
    def __init__(self):
        self.cache: Optional[Dict[str, Any]] = None
        self.cache_time: float = 0
        self.ttl = 600  # 10 minutes

    async def get_current_weather(self) -> Dict[str, Any]:
        """
        Récupère la météo actuelle pour Casablanca (Open-Meteo API en direct ou historique).
        """
        now = time.time()
        if self.cache and (now - self.cache_time < self.ttl):
            return self.cache

        # Appel API Open-Meteo Casablanca (Lat: 33.5731, Lon: -7.5898)
        url = "https://api.open-meteo.com/v1/forecast?latitude=33.5731&longitude=-7.5898&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m"
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                resp = await client.get(url)
                if resp.status_code == 200:
                    data = resp.json()
                    current = data.get("current", {})
                    precip = float(current.get("precipitation", 0.0))
                    temp = float(current.get("temperature_2m", 21.0))
                    humidity = int(current.get("relative_humidity_2m", 65))
                    wind = float(current.get("wind_speed_10m", 12.0))

                    if precip > 2.0:
                        cond = "Pluvieux (Vigilance Circulation)"
                    elif precip > 0.0:
                        cond = "Bruine passagère"
                    elif temp > 28.0:
                        cond = "Chaud et ensoleillé"
                    else:
                        cond = "Ensoleillé / Partiellement nuageux"

                    result = {
                        "temperature_c": temp,
                        "humidity_pct": humidity,
                        "precipitation_mm": precip,
                        "wind_speed_kmh": wind,
                        "condition": cond,
                        "source_type": "LIVE",
                        "timestamp": datetime.now(timezone.utc).isoformat()
                    }
                    self.cache = result
                    self.cache_time = now
                    return result
        except Exception:
            pass

        # Repli robuste sur le dataset Parquet 2024
        if WEATHER_PARQUET.exists():
            try:
                df = pd.read_parquet(WEATHER_PARQUET)
                current_hour = datetime.now(timezone.utc).hour
                sample = df[df["hour"] == current_hour].iloc[0]
                result = {
                    "temperature_c": float(sample["temperature_c"]),
                    "humidity_pct": int(sample["humidity_pct"]),
                    "precipitation_mm": float(sample["precipitation_mm"]),
                    "wind_speed_kmh": float(sample["wind_speed_kmh"]),
                    "condition": "Climat historique moyen",
                    "source_type": "HISTORICAL",
                    "timestamp": datetime.now(timezone.utc).isoformat()
                }
                self.cache = result
                self.cache_time = now
                return result
            except Exception:
                pass

        # Valeurs par défaut raisonnables Casablanca
        return {
            "temperature_c": 21.5,
            "humidity_pct": 68,
            "precipitation_mm": 0.0,
            "wind_speed_kmh": 14.2,
            "condition": "Beau temps océanique",
            "source_type": "DEMO",
            "timestamp": datetime.now(timezone.utc).isoformat()
        }

_weather_instance = None

def get_weather_service() -> WeatherService:
    global _weather_instance
    if _weather_instance is None:
        _weather_instance = WeatherService()
    return _weather_instance
