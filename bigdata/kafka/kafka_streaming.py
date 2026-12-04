#!/usr/bin/env python3
"""
SmartTraffic AI — Couche Apache Kafka (Producteurs, Consommateurs, Déduplication & Retry)
Topics gérés :
- traffic_events
- weather_events
- accident_events
- citizen_reports
- transport_events
- sensor_events

Si aucun broker Kafka n'est actif sur KAFKA_BOOTSTRAP_SERVERS, journalise les événements
validés par schéma dans un tampon local durable sans simuler de flux broker factice.
"""

import json
import logging
import os
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Any, List, Optional, Set

logger = logging.getLogger("smarttraffic.kafka")

try:
    from backend.app.core.paths import (
        IS_SERVERLESS as _IS_SERVERLESS,
        resolve_writable_path as _resolve_writable,
    )
except Exception:
    _IS_SERVERLESS = False
    _resolve_writable = lambda p: Path(p)

KAFKA_TOPICS = [
    "traffic_events",
    "weather_events",
    "accident_events",
    "citizen_reports",
    "transport_events",
    "sensor_events"
]

LOCAL_BUFFER_PATH = _resolve_writable("dataset/processed/kafka_events_buffer.jsonl")


class SmartTrafficKafkaPipeline:
    def __init__(self, bootstrap_servers: Optional[str] = None):
        env_servers = os.getenv("KAFKA_BOOTSTRAP_SERVERS", "").strip()
        self.external_configured = bool(bootstrap_servers or env_servers)
        self.bootstrap_servers = bootstrap_servers or env_servers or "localhost:9092"
        self._seen_event_ids: Set[str] = set()
        self._producer = None
        self.broker_connected = False
        self._init_producer()

    def _init_producer(self):
        if _IS_SERVERLESS and not self.external_configured:
            self.broker_connected = False
            self._producer = None
            return
        try:
            from kafka import KafkaProducer
            self._producer = KafkaProducer(
                bootstrap_servers=self.bootstrap_servers,
                value_serializer=lambda v: json.dumps(v, ensure_ascii=False).encode("utf-8"),
                key_serializer=lambda k: k.encode("utf-8") if k else None,
                retries=3,
                request_timeout_ms=2500,
                max_block_ms=2500
            )
            self.broker_connected = True
            logger.info(f"Connecté au broker Kafka : {self.bootstrap_servers}")
        except Exception as e:
            self.broker_connected = False
            self._producer = None
            logger.info(f"Broker Kafka non actif ({e}) — mode tampon local activé.")

    def validate_event(self, topic: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        if topic not in KAFKA_TOPICS:
            raise ValueError(f"Topic Kafka non autorisé : {topic}")
        event_id = payload.get("event_id") or f"evt-{uuid.uuid4().hex[:12]}"
        return {
            "event_id": event_id,
            "topic": topic,
            "schema_version": "1.0",
            "timestamp": payload.get("timestamp") or datetime.now(timezone.utc).isoformat(),
            "source_type": payload.get("source_type", "SYSTEM"),
            "payload": payload
        }

    def publish_event(self, topic: str, payload: Dict[str, Any], key: Optional[str] = None) -> Dict[str, Any]:
        envelope = self.validate_event(topic, payload)
        eid = envelope["event_id"]

        # Idempotence / Déduplication
        if eid in self._seen_event_ids:
            return {"status": "DUPLICATE_SKIPPED", "event_id": eid, "topic": topic}
        self._seen_event_ids.add(eid)

        if self._producer is not None:
            for attempt in range(3):
                try:
                    future = self._producer.send(topic, key=key or eid, value=envelope)
                    future.get(timeout=3)
                    return {"status": "PUBLISHED_KAFKA", "event_id": eid, "topic": topic}
                except Exception as e:
                    if attempt == 2:
                        logger.warning(f"Échec Kafka après 3 tentatives, repli tampon local : {e}")
                        self.broker_connected = False
                    else:
                        time.sleep(0.2 * (attempt + 1))

        # Stockage tampon JSONL auditable
        LOCAL_BUFFER_PATH.parent.mkdir(parents=True, exist_ok=True)
        with open(LOCAL_BUFFER_PATH, "a", encoding="utf-8") as f:
            f.write(json.dumps(envelope, ensure_ascii=False) + "\n")
        return {"status": "BUFFERED_OFFLINE", "event_id": eid, "topic": topic}

    def get_status(self) -> Dict[str, Any]:
        buffered_count = 0
        if LOCAL_BUFFER_PATH.exists():
            with open(LOCAL_BUFFER_PATH, "r", encoding="utf-8") as f:
                buffered_count = sum(1 for _ in f)
        return {
            "bootstrap_servers": self.bootstrap_servers if (self.external_configured or not _IS_SERVERLESS) else "NON_CONFIGURÉ_SERVERLESS",
            "broker_status": (
                "ONLINE"
                if self.broker_connected
                else ("EXTERNAL_KAFKA_NOT_CONFIGURED" if _IS_SERVERLESS and not self.external_configured else "OFFLINE_BUFFER_READY")
            ),
            "topics": KAFKA_TOPICS,
            "buffered_events_count": buffered_count,
            "deduplicated_seen_ids": len(self._seen_event_ids)
        }


_kafka_pipeline: Optional[SmartTrafficKafkaPipeline] = None

def get_kafka_pipeline() -> SmartTrafficKafkaPipeline:
    global _kafka_pipeline
    if _kafka_pipeline is None:
        _kafka_pipeline = SmartTrafficKafkaPipeline()
    return _kafka_pipeline
