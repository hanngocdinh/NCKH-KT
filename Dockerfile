# Stage 1: Build React + Vite frontend
FROM node:22-alpine AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: FastAPI + ML inference runtime
FROM python:3.12-slim AS runtime
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    MINI_FLOOD_MODE=demo \
    MINI_FLOOD_AI_CONFIG=config/ai.demo.json \
    MINI_FLOOD_MODEL_DIR=models/current \
    MINI_FLOOD_NOTIFICATION_WORKER=1 \
    MINI_FLOOD_MDNS_ENABLED=false \
    MINI_FLOOD_DASHBOARD_PUBLIC_READ=true

RUN pip install --no-cache-dir \
    "fastapi>=0.115.0" \
    "uvicorn[standard]>=0.30.0" \
    "websockets>=12.0" \
    "pydantic>=2.7.0" \
    "python-dotenv>=1.0.0" \
    "requests>=2.31.0" \
    "numpy==2.2.6" \
    "pandas==2.2.3" \
    "scikit-learn==1.8.0" \
    "psycopg[binary,pool]==3.2.13" \
    "psycopg-pool==3.2.8" \
    "joblib==1.5.3"

COPY mini_flood_api.py ./
COPY mini_flood ./mini_flood
COPY config ./config
COPY models ./models
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

EXPOSE 8000
CMD ["sh", "-c", "uvicorn mini_flood_api:app --host 0.0.0.0 --port ${PORT:-8000}"]
