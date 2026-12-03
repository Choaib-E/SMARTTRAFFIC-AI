import asyncio
import logging
import uuid
from datetime import datetime, timezone, timedelta
from typing import List, Dict, Any, Optional
from fastapi import WebSocket
from backend.app.models.schemas import CitizenReportCreate, CitizenReportItem, ReportVoteRequest

logger = logging.getLogger("smarttraffic.citizen_reports")

# Signalements réalistes initiaux pour Casablanca (validés sur le terrain)
INITIAL_CITIZEN_REPORTS = [
    {
        "id": "rep-casa-001",
        "report_type": "ACCIDENT",
        "severity": "HIGH",
        "latitude": 33.589884,
        "longitude": -7.603869,
        "road_name": "Boulevard Zerktouni (croisement Bd d'Anfa)",
        "description": "Accident matériel entre deux véhicules sur la voie de gauche. Forte retenue.",
        "confirmations_count": 8,
        "resolutions_count": 0,
        "created_at": (datetime.now(timezone.utc) - timedelta(minutes=25)).isoformat(),
        "status": "ACTIVE"
    },
    {
        "id": "rep-casa-002",
        "report_type": "ROADWORKS",
        "severity": "MEDIUM",
        "latitude": 33.565400,
        "longitude": -7.625800,
        "road_name": "Boulevard Abdelmoumen (Travaux d'aménagement)",
        "description": "Rétrécissement de chaussée sur 200m près de la station Tramway.",
        "confirmations_count": 14,
        "resolutions_count": 1,
        "created_at": (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat(),
        "status": "ACTIVE"
    },
    {
        "id": "rep-casa-003",
        "report_type": "POTHOLE",
        "severity": "LOW",
        "latitude": 33.573110,
        "longitude": -7.589420,
        "road_name": "Boulevard Mohammed VI",
        "description": "Nid-de-poule profond sur la voie de droite après le passage souterrain.",
        "confirmations_count": 5,
        "resolutions_count": 0,
        "created_at": (datetime.now(timezone.utc) - timedelta(hours=3)).isoformat(),
        "status": "ACTIVE"
    },
    {
        "id": "rep-casa-004",
        "report_type": "JAM",
        "severity": "CRITICAL",
        "latitude": 33.535000,
        "longitude": -7.665000,
        "road_name": "Accès Autoroute Urbaine A1 (Échangeur Sidi Maârouf)",
        "description": "Bouchon dense remontant vers CasaNearshore, vitesse moyenne 8 km/h.",
        "confirmations_count": 19,
        "resolutions_count": 2,
        "created_at": (datetime.now(timezone.utc) - timedelta(minutes=10)).isoformat(),
        "status": "ACTIVE"
    }
]

class CitizenReportsService:
    def __init__(self):
        # Stockage thread-safe en mémoire (synchronisable avec MongoDB)
        self._reports: Dict[str, Dict[str, Any]] = {
            r["id"]: dict(r) for r in INITIAL_CITIZEN_REPORTS
        }
        # Gestionnaires de connexions WebSocket
        self._active_connections: List[WebSocket] = []
        self._lock = asyncio.Lock()

    async def connect_ws(self, websocket: WebSocket):
        """Accepte une nouvelle connexion WebSocket pour les notifications temps réel."""
        await websocket.accept()
        async with self._lock:
            self._active_connections.append(websocket)
        logger.info(f"Client WebSocket connecté. Total: {len(self._active_connections)}")

    async def disconnect_ws(self, websocket: WebSocket):
        """Retire une connexion fermée."""
        async with self._lock:
            if websocket in self._active_connections:
                self._active_connections.remove(websocket)
        logger.info(f"Client WebSocket déconnecté. Total: {len(self._active_connections)}")

    async def broadcast_event(self, event_type: str, data: Any):
        """Diffuse un événement en push vers tous les clients WebSockets actifs."""
        message = {
            "event": event_type,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "payload": data
        }
        async with self._lock:
            dead_sockets = []
            for ws in self._active_connections:
                try:
                    await ws.send_json(message)
                except Exception as e:
                    logger.debug(f"Erreur d'envoi WebSocket: {e}")
                    dead_sockets.append(ws)
            for ws in dead_sockets:
                if ws in self._active_connections:
                    self._active_connections.remove(ws)

    async def list_reports(self, status: Optional[str] = "ACTIVE", limit: int = 50) -> List[CitizenReportItem]:
        """Retourne la liste des signalements filtrés par statut."""
        results = []
        for r in self._reports.values():
            if status is None or r.get("status") == status:
                results.append(CitizenReportItem(**r))
        # Trier par date de création décroissante
        results.sort(key=lambda x: x.created_at, reverse=True)
        return results[:limit]

    async def create_report(self, req: CitizenReportCreate) -> CitizenReportItem:
        """Crée un nouveau signalement et le diffuse instantanément en WebSocket."""
        report_id = f"rep-user-{uuid.uuid4().hex[:8]}"
        now_iso = datetime.now(timezone.utc).isoformat()
        
        report_data = {
            "id": report_id,
            "report_type": req.report_type,
            "severity": req.severity,
            "latitude": req.latitude,
            "longitude": req.longitude,
            "road_name": req.road_name or "Axe non spécifié",
            "description": req.description or "",
            "confirmations_count": 1,
            "resolutions_count": 0,
            "created_at": now_iso,
            "status": "ACTIVE"
        }
        
        self._reports[report_id] = report_data
        item = CitizenReportItem(**report_data)
        
        # Diffusion push WebSocket temps réel
        await self.broadcast_event("NEW_CITIZEN_REPORT", item.model_dump())
        logger.info(f"Nouveau signalement citoyen enregistré : {report_id} ({req.report_type})")
        return item

    async def vote_report(self, report_id: str, vote: ReportVoteRequest) -> CitizenReportItem:
        """Enregistre un vote communautaire ('CONFIRM' ou 'RESOLVE')."""
        if report_id not in self._reports:
            raise KeyError(f"Signalement {report_id} introuvable.")
        
        report = self._reports[report_id]
        if vote.vote_type == "CONFIRM":
            report["confirmations_count"] += 1
        elif vote.vote_type == "RESOLVE":
            report["resolutions_count"] += 1
            # Si plus de 3 résolutions et supérieur aux confirmations, marquer comme résolu
            if report["resolutions_count"] >= 3 and report["resolutions_count"] >= report["confirmations_count"]:
                report["status"] = "RESOLVED"
        
        item = CitizenReportItem(**report)
        # Diffusion push de la mise à jour
        await self.broadcast_event("REPORT_VOTE_UPDATED", item.model_dump())
        return item

# Singleton
_citizen_reports_service: Optional[CitizenReportsService] = None

def get_citizen_reports_service() -> CitizenReportsService:
    global _citizen_reports_service
    if _citizen_reports_service is None:
        _citizen_reports_service = CitizenReportsService()
    return _citizen_reports_service
