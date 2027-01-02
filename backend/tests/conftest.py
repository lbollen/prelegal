from pathlib import Path

import pytest

from app.config import Settings


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    """A temporary database and a miniature version of the exported frontend."""
    static_dir = tmp_path / "static"
    (static_dir / "nda").mkdir(parents=True)
    (static_dir / "index.html").write_text("login page")
    (static_dir / "nda/index.html").write_text("nda page")
    (static_dir / "404.html").write_text("not found page")
    return Settings(database_path=tmp_path / "data/prelegal.db", static_dir=static_dir)
