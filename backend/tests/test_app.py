import sqlite3
from dataclasses import replace
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings, load_settings
from app.db import connect
from app.main import create_app

INSERT_USER = "INSERT INTO users (email, password_hash) VALUES (?, 'hash')"


def count_users(settings: Settings) -> int:
    with connect(settings.database_path) as connection:
        return connection.execute("SELECT count(*) FROM users").fetchone()[0]


def test_health_reports_ok(settings: Settings):
    with TestClient(create_app(settings)) as client:
        response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_health_reports_a_missing_database(settings: Settings):
    with TestClient(create_app(settings)) as client:
        settings.database_path.unlink()
        assert client.get("/api/health").status_code == 503
    assert not settings.database_path.exists()


def test_every_start_begins_with_an_empty_database(settings: Settings):
    with TestClient(create_app(settings)):
        with connect(settings.database_path) as connection:
            connection.execute(INSERT_USER, ["a@example.com"])
        assert count_users(settings) == 1
    with TestClient(create_app(settings)):
        assert count_users(settings) == 0


def test_emails_are_unique_regardless_of_case(settings: Settings):
    with TestClient(create_app(settings)):
        with pytest.raises(sqlite3.IntegrityError), connect(settings.database_path) as connection:
            connection.execute(INSERT_USER, ["a@example.com"])
            connection.execute(INSERT_USER, ["A@Example.com"])
        assert count_users(settings) == 0, "the failed transaction is rolled back"


def test_serves_the_frontend(settings: Settings):
    with TestClient(create_app(settings)) as client:
        assert client.get("/").text == "login page"
        assert client.get("/draft/").text == "draft page"
        redirect = client.get("/draft", follow_redirects=False)
        assert redirect.is_redirect
        assert redirect.headers["location"].endswith("/draft/")


def test_unknown_pages_get_the_frontend_404(settings: Settings):
    with TestClient(create_app(settings)) as client:
        response = client.get("/nope")
    assert response.status_code == 404
    assert response.text == "not found page"


@pytest.mark.parametrize("method", ["GET", "POST"])
def test_unknown_api_paths_get_a_json_404(settings: Settings, method: str):
    with TestClient(create_app(settings)) as client:
        response = client.request(method, "/api/nope")
    assert response.status_code == 404
    assert response.json() == {"detail": "Not Found"}


def test_runs_without_a_built_frontend(settings: Settings, tmp_path: Path):
    with TestClient(create_app(replace(settings, static_dir=tmp_path / "missing"))) as client:
        assert client.get("/api/health").status_code == 200
        assert client.get("/").status_code == 404


def test_settings_come_from_the_environment(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("PRELEGAL_DATABASE_PATH", "/data/test.db")
    monkeypatch.setenv("PRELEGAL_STATIC_DIR", "/static")
    monkeypatch.setenv("OPENROUTER_API_KEY", "secret")
    assert load_settings() == Settings(Path("/data/test.db"), Path("/static"), "secret")
    assert "secret" not in repr(load_settings())


def test_a_blank_api_key_counts_as_missing(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "")
    assert load_settings().openrouter_api_key is None
