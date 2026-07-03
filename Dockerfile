# Backend image
FROM python:3.9-slim AS backend
WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    libpq-dev \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# Copy backend source
COPY backend/ ./

# Create non-root user and directories
RUN useradd -m -r appuser && \
    mkdir -p /app/backups /app/logs && \
    chown -R appuser:appuser /app

USER appuser

EXPOSE 8000 8001
