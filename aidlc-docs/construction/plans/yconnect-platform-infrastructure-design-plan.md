# Infrastructure Design Plan

## Plan Overview
Map the Y-Connect platform components to concrete infrastructure services. The deployment target is already defined: Docker Compose on local Ubuntu Server.

---

## Infrastructure Questions

### Question 1
For the WebSocket support (Django Channels), should the deployment use:

A) Daphne as ASGI server (separate container) alongside Gunicorn for HTTP (recommended for Channels)
B) Uvicorn as ASGI server handling both HTTP and WebSocket in one container
C) Gunicorn for HTTP + a separate Daphne container for WebSocket only
D) Other (please describe after [Answer]: tag below)

[Answer]: C

---

### Question 2
For the local Ubuntu server, what is the expected available resources?

A) Minimal (2 CPU, 4GB RAM) — single small server
B) Moderate (4 CPU, 8GB RAM) — dedicated server for this application
C) Generous (8+ CPU, 16+ GB RAM) — shared server with other applications
D) Other (please describe after [Answer]: tag below)

[Answer]: B

---

### Question 3
Should the system include any monitoring/alerting beyond application logs?

A) Basic — application logs to files + stdout (Docker logs)
B) Moderate — structured logging (JSON) + log rotation + health check endpoints
C) Advanced — Prometheus metrics + Grafana dashboards + alerting
D) Not needed for initial deployment, can add later
E) Other (please describe after [Answer]: tag below)

[Answer]: C

---

## Infrastructure Design Steps

- [y ] Define Docker Compose service architecture
- [ y] Define Nginx configuration (reverse proxy, static files)
- [ y] Define PostgreSQL configuration
- [ y] Define Redis configuration
- [ y] Define Celery worker + Beat configuration
- [ y] Define volume mounts and data persistence
- [ y] Define networking and port mapping
- [ y] Define environment variable management
- [ y] Create deployment architecture document

---
