import asyncio
import logging
import math
import uuid
from datetime import datetime, timezone, timedelta
from typing import List, Dict, Any, Optional
from fastapi import WebSocket
from backend.app.database.mongodb import ensure_mongo_connected
from backend.app.models.schemas import (
    CitizenReportCreate,
    CitizenReportItem,
    ReportVoteRequest,
    ReportWorkflowUpdateRequest
)

def _dist_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))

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
        # Stockage thread-safe en mémoire (synchronisable avec MongoDB Atlas)
        self._reports: Dict[str, Dict[str, Any]] = {
            r["id"]: dict(r) for r in INITIAL_CITIZEN_REPORTS
        }
        self._db_seeded: bool = False
        # Gestionnaires de connexions WebSocket
        self._active_connections: List[WebSocket] = []
        self._lock = asyncio.Lock()

    async def _ensure_db_collection(self):
        """Retourne la collection MongoDB citizen_reports si disponible, en initialisant uniquement si vide."""
        db = await ensure_mongo_connected()
        if db is None:
            return None
        col = db["citizen_reports"]
        if not self._db_seeded:
            try:
                existing_count = await col.count_documents({})
                if existing_count == 0:
                    await col.insert_many([dict(r) for r in INITIAL_CITIZEN_REPORTS])
                self._db_seeded = True
            except Exception as e:
                logger.warning(f"Lecture/initialisation collection citizen_reports ignorée : {e}")
                return None
        return col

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
        """Retourne la liste des signalements filtrés par statut (MongoDB prioritaire, sinon mémoire)."""
        col = await self._ensure_db_collection()
        source_docs: List[Dict[str, Any]]
        if col is not None:
            try:
                query: Dict[str, Any] = {}
                if status == "ACTIVE":
                    query = {"status": {"$in": ["ACTIVE", "VERIFIED", "IN_PROGRESS"]}}
                elif status is not None and status != "ALL":
                    query = {"status": status}
                cursor = col.find(query, {"_id": 0}).sort("created_at", -1).limit(limit)
                source_docs = await cursor.to_list(length=limit)
                for doc in source_docs:
                    if doc.get("id"):
                        self._reports[doc["id"]] = doc
                return [CitizenReportItem(**d) for d in source_docs]
            except Exception as e:
                logger.warning(f"Repli mémoire sur list_reports : {e}")

        results = []
        for r in self._reports.values():
            if status is None or status == "ALL":
                results.append(CitizenReportItem(**r))
            elif status == "ACTIVE" and r.get("status") in ("ACTIVE", "VERIFIED", "IN_PROGRESS"):
                results.append(CitizenReportItem(**r))
            elif r.get("status") == status:
                results.append(CitizenReportItem(**r))
        # Trier par date de création décroissante
        results.sort(key=lambda x: x.created_at, reverse=True)
        return results[:limit]

    async def create_report(self, req: CitizenReportCreate) -> CitizenReportItem:
        """
        Crée un nouveau signalement ou fusionne automatiquement un doublon proche (<150m & <30 min)
        avec persistance MongoDB Atlas et diffusion WebSocket lorsqu'actif.
        """
        now_dt = datetime.now(timezone.utc)
        now_iso = now_dt.isoformat()
        col = await self._ensure_db_collection()

        candidates: List[Dict[str, Any]] = list(self._reports.values())
        if col is not None:
            try:
                cursor = col.find(
                    {"status": {"$in": ["ACTIVE", "VERIFIED", "IN_PROGRESS"]}, "report_type": req.report_type},
                    {"_id": 0},
                )
                candidates = await cursor.to_list(length=200)
            except Exception:
                pass

        # Anti-doublon spatio-temporel : même type à moins de 150 m et moins de 30 minutes
        for existing in candidates:
            if (
                existing.get("status") in ("ACTIVE", "VERIFIED", "IN_PROGRESS")
                and existing.get("report_type") == req.report_type
            ):
                d_m = _dist_meters(req.latitude, req.longitude, existing["latitude"], existing["longitude"])
                try:
                    created_dt = datetime.fromisoformat(existing["created_at"])
                    age_min = (now_dt - created_dt).total_seconds() / 60.0
                except Exception:
                    age_min = 999.0
                if d_m <= 150.0 and age_min <= 30.0:
                    existing["confirmations_count"] = existing.get("confirmations_count", 1) + 1
                    self._reports[existing["id"]] = existing
                    if col is not None:
                        try:
                            await col.update_one(
                                {"id": existing["id"]},
                                {"$set": {"confirmations_count": existing["confirmations_count"]}},
                            )
                        except Exception:
                            pass
                    merged_payload = {**existing, "deduplicated": True}
                    item = CitizenReportItem(**merged_payload)
                    await self.broadcast_event("REPORT_VOTE_UPDATED", item.model_dump())
                    logger.info(f"Doublon fusionné sur signalement existant : {existing['id']} (d={d_m:.0f}m)")
                    return item

        report_id = f"rep-user-{uuid.uuid4().hex[:8]}"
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
            "status": "ACTIVE",
            "assigned_to": None,
            "verified_by": None,
            "verified_at": None,
            "resolved_at": None,
            "resolution_time_min": None,
            "resolution_notes": None,
            "deduplicated": False
        }

        self._reports[report_id] = report_data
        if col is not None:
            try:
                await col.insert_one(dict(report_data))
            except Exception as e:
                logger.warning(f"Échec écriture MongoDB signalement {report_id} : {e}")
        item = CitizenReportItem(**report_data)

        # Diffusion push WebSocket temps réel
        await self.broadcast_event("NEW_CITIZEN_REPORT", item.model_dump())
        logger.info(f"Nouveau signalement citoyen enregistré : {report_id} ({req.report_type})")
        return item

    async def vote_report(self, report_id: str, vote: ReportVoteRequest) -> CitizenReportItem:
        """Enregistre un vote communautaire ('CONFIRM' ou 'RESOLVE')."""
        col = await self._ensure_db_collection()
        report = self._reports.get(report_id)
        if report is None and col is not None:
            try:
                report = await col.find_one({"id": report_id}, {"_id": 0})
            except Exception:
                report = None
        if report is None:
            raise KeyError(f"Signalement {report_id} introuvable.")

        if vote.vote_type == "CONFIRM":
            report["confirmations_count"] = report.get("confirmations_count", 1) + 1
        elif vote.vote_type == "RESOLVE":
            report["resolutions_count"] = report.get("resolutions_count", 0) + 1
            if report["resolutions_count"] >= 3 and report["resolutions_count"] >= report["confirmations_count"]:
                now_dt = datetime.now(timezone.utc)
                report["status"] = "RESOLVED"
                report["resolved_at"] = now_dt.isoformat()
                try:
                    c_dt = datetime.fromisoformat(report["created_at"])
                    report["resolution_time_min"] = round(max(1.0, (now_dt - c_dt).total_seconds() / 60.0), 1)
                except Exception:
                    pass

        self._reports[report_id] = report
        if col is not None:
            try:
                await col.update_one({"id": report_id}, {"$set": dict(report)}, upsert=True)
            except Exception:
                pass
        item = CitizenReportItem(**report)
        await self.broadcast_event("REPORT_VOTE_UPDATED", item.model_dump())
        return item

    async def update_workflow(self, report_id: str, upd: ReportWorkflowUpdateRequest) -> CitizenReportItem:
        """Met à jour le cycle de traitement superviseur d'un incident (vérification, affectation, résolution)."""
        col = await self._ensure_db_collection()
        report = self._reports.get(report_id)
        if report is None and col is not None:
            try:
                report = await col.find_one({"id": report_id}, {"_id": 0})
            except Exception:
                report = None
        if report is None:
            raise KeyError(f"Signalement {report_id} introuvable.")

        allowed = {"ACTIVE", "VERIFIED", "IN_PROGRESS", "RESOLVED"}
        next_status = upd.status.upper()
        if next_status not in allowed:
            raise ValueError(f"Statut invalide : {next_status}")

        now_dt = datetime.now(timezone.utc)
        now_iso = now_dt.isoformat()

        report["status"] = next_status
        if upd.assigned_to is not None:
            report["assigned_to"] = upd.assigned_to.strip() or None
        if upd.resolution_notes is not None:
            report["resolution_notes"] = upd.resolution_notes.strip() or None

        if next_status in ("VERIFIED", "IN_PROGRESS") and not report.get("verified_at"):
            report["verified_at"] = now_iso
            report["verified_by"] = upd.verified_by or "Centre Supervision Casa"

        if next_status == "RESOLVED":
            report["resolved_at"] = now_iso
            if not report.get("verified_at"):
                report["verified_at"] = now_iso
                report["verified_by"] = upd.verified_by or "Centre Supervision Casa"
            try:
                c_dt = datetime.fromisoformat(report["created_at"])
                report["resolution_time_min"] = round(max(1.0, (now_dt - c_dt).total_seconds() / 60.0), 1)
            except Exception:
                report["resolution_time_min"] = 15.0

        self._reports[report_id] = report
        if col is not None:
            try:
                await col.update_one({"id": report_id}, {"$set": dict(report)}, upsert=True)
            except Exception:
                pass
        item = CitizenReportItem(**report)
        await self.broadcast_event("REPORT_WORKFLOW_UPDATED", item.model_dump())
        return item

# Singleton
_citizen_reports_service: Optional[CitizenReportsService] = None

def get_citizen_reports_service() -> CitizenReportsService:
    global _citizen_reports_service
    if _citizen_reports_service is None:
        _citizen_reports_service = CitizenReportsService()
    return _citizen_reports_service
