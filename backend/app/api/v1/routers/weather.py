from fastapi import APIRouter, Depends
from backend.app.models.schemas import WeatherCurrent
from backend.app.services.weather_service import get_weather_service, WeatherService

router = APIRouter(prefix="/weather", tags=["Conditions Météorologiques"])

@router.get("/current", response_model=WeatherCurrent)
async def get_current(service: WeatherService = Depends(get_weather_service)):
    """
    Conditions météorologiques en temps réel à Casablanca (impactant la circulation).
    """
    data = await service.get_current_weather()
    return WeatherCurrent(**data)
