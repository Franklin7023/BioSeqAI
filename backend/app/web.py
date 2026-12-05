from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

FRONTEND_ROUTES = ("/", "/sequence", "/features", "/toolkit", "/results", "/about")


def mount_frontend(app: FastAPI, dist: Path) -> None:
    index = dist / "index.html"
    favicon = dist / "favicon.png"
    if not index.is_file() or not favicon.is_file():
        raise RuntimeError("BIOSEQAI_FRONTEND_DIST_DIR must point to a complete Vite build.")
    app.mount("/assets", StaticFiles(directory=dist / "assets"), name="frontend-assets")

    def serve_index() -> FileResponse:
        return FileResponse(index, headers={"Cache-Control": "no-cache"})

    def serve_favicon() -> FileResponse:
        return FileResponse(favicon)

    for route in FRONTEND_ROUTES:
        app.add_api_route(route, serve_index, methods=["GET", "HEAD"], include_in_schema=False)
    app.add_api_route(
        "/favicon.png", serve_favicon, methods=["GET", "HEAD"], include_in_schema=False
    )
