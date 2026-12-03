FROM node:24-bookworm-slim AS frontend
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.13-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    BIOSEQAI_FRONTEND_DIST_DIR=/srv/bioseqai/frontend/dist
WORKDIR /srv/bioseqai
COPY backend/pyproject.toml backend/pyproject.toml
COPY backend/app/ backend/app/
RUN python -m pip install --no-cache-dir ./backend \
    && useradd --system --uid 10001 --user-group bioseqai
COPY --from=frontend /build/frontend/dist/ frontend/dist/
COPY LICENSE ./
USER bioseqai
EXPOSE 10000
CMD ["sh", "-c", "exec python -m uvicorn app.main:app --host 0.0.0.0 --port \"${PORT:-10000}\""]
