import uuid
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect, status
from backend.app.models.schemas import (
    TrafficFlowResponse, 
    IncidentItem, 
    CitizenReportCreate, 
    CitizenReportItem, 
    ReportVoteRequest,
    ReportWorkflowUpdateRequest,
    TrafficAnomalyItem,
    WhatIfSimulationRequest,
    WhatIfSimulationResponse,
    ImpactedRoadSegment
)
from backend.app.api.deps import get_current_admin
from backend.app.core.paths import IS_SERVERLESS
from backend.app.services.tomtom_client import get_tomtom_client, TomTomClient
from backend.app.services.citizen_reports_service import get_citizen_reports_service, CitizenReportsService

router = APIRouter(prefix="/traffic", tags=["Conditions de Circulation & Smart City"])

@router.get("/flow", response_model=TrafficFlowResponse)
async def get_flow(client: TomTomClient = Depends(get_tomtom_client)):
    """
    Récupère la vitesse moyenne et l'état de congestion des axes majeurs de Casablanca.
    """
    data = await client.get_traffic_flow()
    return TrafficFlowResponse(**data)

@router.get("/incidents", response_model=List[IncidentItem])
async def get_incidents(client: TomTomClient = Depends(get_tomtom_client)):
    """
    Récupère la liste des incidents, ralentissements et chantiers routiers en cours à Casablanca.
    """
    incidents = await client.get_traffic_incidents()
    return [IncidentItem(**item) for item in incidents]

@router.get("/summary")
async def get_traffic_summary(client: TomTomClient = Depends(get_tomtom_client)):
    """
    Synthèse exécutive du trafic urbain pour la page d'accueil et le Dashboard.
    """
    flow = await client.get_traffic_flow()
    incidents = await client.get_traffic_incidents()
    
    fluid_count = sum(1 for s in flow["segments"] if s["congestion_level"] == "FLUID")
    moderate_count = sum(1 for s in flow["segments"] if s["congestion_level"] == "MODERATE")
    heavy_count = sum(1 for s in flow["segments"] if s["congestion_level"] in ["HEAVY", "CRITICAL"])

    return {
        "status": "NORMAL" if heavy_count < len(flow["segments"]) / 2 else "PERTURBED",
        "average_speed_kmh": flow["average_speed_kmh"],
        "congestion_ratio": flow["overall_congestion_ratio"],
        "active_incidents_count": len(incidents),
        "segments_breakdown": {
            "fluid": fluid_count,
            "moderate": moderate_count,
            "congested": heavy_count
        },
        "source_type": flow["source_type"]
    }

# ----------------- Signalements Citoyens & Crowdsourcing -----------------
@router.get("/reports", response_model=List[CitizenReportItem])
async def list_citizen_reports(
    status_filter: Optional[str] = "ACTIVE",
    service: CitizenReportsService = Depends(get_citizen_reports_service)
):
    """
    Liste les signalements communautaires déclarés par les conducteurs et citoyens.
    """
    return await service.list_reports(status=status_filter)

@router.post("/reports", response_model=CitizenReportItem, status_code=status.HTTP_201_CREATED)
async def create_citizen_report(
    report: CitizenReportCreate,
    service: CitizenReportsService = Depends(get_citizen_reports_service)
):
    """
    Déclare un nouvel incident communautaire (accident, nid-de-poule, route bloquée, travaux, etc.).
    Diffusé instantanément par WebSocket à tous les usagers connectés.
    """
    return await service.create_report(report)

@router.post("/reports/{report_id}/vote", response_model=CitizenReportItem)
async def vote_citizen_report(
    report_id: str,
    vote: ReportVoteRequest,
    service: CitizenReportsService = Depends(get_citizen_reports_service)
):
    """
    Validation communautaire : confirme la présence de l'incident ou indique qu'il est résolu.
    """
    try:
        return await service.vote_report(report_id, vote)
    except KeyError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Signalement introuvable.")

@router.patch("/reports/{report_id}/workflow", response_model=CitizenReportItem)
async def update_citizen_report_workflow(
    report_id: str,
    payload: ReportWorkflowUpdateRequest,
    current_admin: dict = Depends(get_current_admin),
    service: CitizenReportsService = Depends(get_citizen_reports_service)
):
    """
    Supervision opérateur (ADMIN requis) : vérification, affectation d'une équipe et suivi du temps de résolution.
    """
    if not payload.verified_by and current_admin.get("email"):
        payload.verified_by = str(current_admin["email"])
    try:
        return await service.update_workflow(report_id, payload)
    except KeyError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Signalement introuvable.")
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(ve))

@router.get("/realtime-status")
async def get_realtime_transport_status():
    """
    Indique au frontend le mode temps réel réellement supporté par l'hébergeur
    (WebSocket natif sur ASGI/Uvicorn vs Polling HTTP sur Vercel Serverless).
    """
    return {
        "mode": "HTTP_POLLING_SERVERLESS" if IS_SERVERLESS else "WEBSOCKET_NATIVE",
        "websocket_supported": not IS_SERVERLESS,
        "ws_path": "/api/traffic/ws",
        "recommended_poll_interval_ms": 15000,
        "note": (
            "Vercel Functions ne supportent pas les WebSockets TCP persistants ; "
            "activer un service WS externe (VITE_WS_URL) ou utiliser le polling REST adaptatif."
            if IS_SERVERLESS
            else "Flux WebSocket natif actif sur serveur ASGI Uvicorn."
        ),
    }


@router.websocket("/ws")
async def traffic_websocket_endpoint(
    websocket: WebSocket,
    service: CitizenReportsService = Depends(get_citizen_reports_service)
):
    """
    Flux WebSocket temps réel pour recevoir les nouveaux signalements, votes et alertes trafic.
    """
    await service.connect_ws(websocket)
    try:
        while True:
            # Maintenir la boucle de lecture / heartbeat
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        await service.disconnect_ws(websocket)
    except Exception:
        await service.disconnect_ws(websocket)

# ----------------- Détection des Anomalies de Circulation -----------------
@router.get("/anomalies", response_model=List[TrafficAnomalyItem])
async def detect_traffic_anomalies(client: TomTomClient = Depends(get_tomtom_client)):
    """
    Détecte automatiquement les anomalies et ruptures anormales de circulation
    en comparant les vitesses réelles instantanées avec les profils historiques attendus.
    """
    flow = await client.get_traffic_flow()
    anomalies: List[TrafficAnomalyItem] = []
    
    for seg in flow.get("segments", []):
        v_current = seg.get("current_speed_kmh", 50.0)
        v_free = seg.get("free_flow_speed_kmh", 50.0)
        
        # Chute de vitesse supérieure à 45% par rapport à la vitesse de référence
        if v_free > 0 and v_current < v_free * 0.55:
            drop_pct = round(((v_free - v_current) / v_free) * 100, 1)
            score = min(1.0, round(drop_pct / 100 * 1.2, 2))
            
            sev = "MODERATE"
            if drop_pct >= 75:
                sev = "CRITICAL"
            elif drop_pct >= 60:
                sev = "HIGH"
                
            cause = "Ralentissement inhabituel sévère"
            if drop_pct >= 70:
                cause = "Blocage suspect ou accident non répertorié"
            elif seg.get("road_closure"):
                cause = "Fermeture ou chantier de voirie"

            anomalies.append(TrafficAnomalyItem(
                anomaly_id=f"anom-{seg.get('segment_id', uuid.uuid4().hex[:6])}",
                segment_id=seg.get("segment_id", "seg-unknown"),
                road_name=seg.get("road_name", "Axe urbain"),
                current_speed_kmh=v_current,
                historical_avg_speed_kmh=v_free,
                speed_drop_pct=drop_pct,
                severity=sev,
                anomaly_score=score,
                detected_at=datetime.now(timezone.utc).isoformat(),
                probable_cause=cause,
                location=seg.get("coordinates", [])
            ))
            
    # Trier par score d'anomalie décroissant
    anomalies.sort(key=lambda a: a.anomaly_score, reverse=True)
    return anomalies

# ----------------- Simulateur Urbain What-If -----------------
@router.post("/simulate-what-if", response_model=WhatIfSimulationResponse)
async def simulate_what_if_scenario(
    req: WhatIfSimulationRequest,
    client: TomTomClient = Depends(get_tomtom_client)
):
    """
    Simulateur de scénarios d'urbanisme (fermeture de boulevards, chantiers, accidents majeurs).
    Projette le report de charge et la dégradation de vitesse sur les axes adjacents.
    """
    flow = await client.get_traffic_flow()
    closed_names_lower = [c.lower() for c in req.closed_road_names]
    
    impacted: List[ImpactedRoadSegment] = []
    detours: List[Dict[str, Any]] = []
    
    total_drop = 0.0
    for seg in flow.get("segments", []):
        r_name = seg.get("road_name", "")
        init_speed = seg.get("current_speed_kmh", 45.0)
        
        # Si c'est l'axe fermé
        if any(c in r_name.lower() for c in closed_names_lower):
            proj_speed = 0.0
            loss_pct = 100.0
            total_drop += 100.0
            impacted.append(ImpactedRoadSegment(
                road_name=f"{r_name} (FERMÉ)",
                initial_speed_kmh=init_speed,
                projected_speed_kmh=proj_speed,
                speed_loss_pct=loss_pct,
                projected_congestion="BLOCKED",
                additional_delay_min=30.0
            ))
        else:
            # Axes adjacents subissant le report de trafic (+req.traffic_increase_pct)
            surcharge_factor = 1.0 - (req.traffic_increase_pct / 100.0 * 0.75)
            proj_speed = max(5.0, round(init_speed * surcharge_factor, 1))
            loss_pct = round(((init_speed - proj_speed) / max(1.0, init_speed)) * 100, 1)
            total_drop += loss_pct
            
            cong_level = "MODERATE"
            if proj_speed < 18:
                cong_level = "CRITICAL"
            elif proj_speed < 28:
                cong_level = "HEAVY"

            impacted.append(ImpactedRoadSegment(
                road_name=r_name,
                initial_speed_kmh=init_speed,
                projected_speed_kmh=proj_speed,
                speed_loss_pct=loss_pct,
                projected_congestion=cong_level,
                additional_delay_min=round((seg.get("current_travel_time_sec", 60) * (loss_pct / 100)) / 60, 1)
            ))

    avg_increase = round(total_drop / max(1, len(impacted)), 1)
    
    # Recommandations d'itinéraires de délestage
    detours.append({
        "detour_name": "Rocade Sud & Voie Express Côtière",
        "recommended_for": "Trafic de transit Ouest-Est",
        "capacity_available": "72%",
        "time_penalty_min": 6.5
    })
    detours.append({
        "detour_name": "Ligne Tramway T1 / T2 (Pôle Oasis & Casa-Port)",
        "recommended_for": "Navetteurs domicile-travail",
        "capacity_available": "Cadence 6 min",
        "time_penalty_min": -4.0  # Plus rapide en tramway !
    })

    sim_id = f"sim-{uuid.uuid4().hex[:8]}"
    summary_text = (
        f"Scénario à {req.peak_hour}h00 : La fermeture de {len(req.closed_road_names)} axe(s) majeur(s) "
        f"provoque un report moyen de +{req.traffic_increase_pct}% de volume, augmentant la saturation "
        f"globale de +{avg_increase}% sur les artères adjacentes de Casablanca."
    )

    return WhatIfSimulationResponse(
        simulation_id=sim_id,
        closed_axes=req.closed_road_names,
        peak_hour=req.peak_hour,
        overall_congestion_increase_pct=avg_increase,
        impacted_segments=impacted,
        recommended_detours=detours,
        summary=summary_text
    )
