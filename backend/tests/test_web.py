import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.settings import Settings


def test_frontend_bundle_and_api_share_an_origin(tmp_path):
    html = '<!doctype html><html lang="zh-CN"><title>BioSeqAI</title></html>'
    (tmp_path / "index.html").write_text(html, encoding="utf-8")
    (tmp_path / "favicon.png").write_bytes(b"favicon")
    assets = tmp_path / "assets"
    assets.mkdir()
    (assets / "app.js").write_text("export {};", encoding="utf-8")

    with TestClient(create_app(Settings(frontend_dist_dir=tmp_path))) as client:
        for route in ("/", "/sequence", "/features", "/toolkit", "/results", "/about"):
            response = client.get(route)
            assert response.status_code == 200
            assert response.text == html
            assert response.headers["cache-control"] == "no-cache"
        assert client.head("/results").content == b""
        assert client.get("/favicon.png").headers["content-type"] == "image/png"
        assert client.get("/assets/app.js").text == "export {};"
        assert client.get("/assets/missing.js").status_code == 404
        assert client.get("/api/v1/health").json()["data"]["status"] == "ok"
        assert client.get("/api/v1/unknown").json()["error"]["code"] == "HTTP_404"


def test_explicit_missing_frontend_build_fails_configuration(tmp_path):
    with pytest.raises(RuntimeError, match="complete Vite build"):
        create_app(Settings(frontend_dist_dir=tmp_path))
