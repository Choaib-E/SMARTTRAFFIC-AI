# Dockerfile racine pour déploiement Back4app Containers, Render et Docker Cloud
FROM python:3.12-slim AS builder

WORKDIR /app

COPY backend/requirements.docker.txt .
RUN pip install --no-cache-dir --user -r requirements.docker.txt

# Runner allégé sans compilateurs
FROM python:3.12-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /root/.local /root/.local
ENV PATH=/root/.local/bin:$PATH \
    PYTHONPATH=/app \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8080

# Code backend, modules annexes, modèle ML, GTFS et données traitées
COPY backend/ ./backend/
COPY bigdata/ ./bigdata/
COPY data_engineering/ ./data_engineering/
COPY machine_learning/ ./machine_learning/
COPY gtfs-tramway/ ./gtfs-tramway/
COPY dataset/processed/ ./dataset/processed/
COPY dataset/analytics/ ./dataset/analytics/
COPY dataset/raw/statistiqes_accidents_*.xlsx ./dataset/raw/
COPY dataset/datasets_catalog.json ./dataset/datasets_catalog.json

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD sh -c 'curl -f http://localhost:${PORT:-8080}/api/health || exit 1'

CMD ["sh", "-c", "python -m uvicorn backend.app.main:app --host 0.0.0.0 --port ${PORT:-8080} --proxy-headers --forwarded-allow-ips='*'"]
