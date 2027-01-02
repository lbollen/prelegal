from pathlib import Path

import pytest

from app.config import Settings


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    """A temporary database and a miniature version of the exported frontend."""
    static_dir = tmp_path / "static"
    (static_dir / "draft").mkdir(parents=True)
    (static_dir / "index.html").write_text("login page")
    (static_dir / "draft/index.html").write_text("draft page")
    (static_dir / "404.html").write_text("not found page")
    return Settings(database_path=tmp_path / "data/prelegal.db", static_dir=static_dir)


@pytest.fixture(autouse=True)
def no_llm_calls(monkeypatch: pytest.MonkeyPatch) -> None:
    """Tests must never spend money; those that need an answer replace this fake."""

    def fail(**_: object) -> None:
        pytest.fail("A test tried to call the LLM")

    monkeypatch.setattr("app.llm.completion", fail)
