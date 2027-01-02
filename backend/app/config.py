import os
from dataclasses import dataclass, field
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]


@dataclass(frozen=True)
class Settings:
    database_path: Path
    static_dir: Path
    openrouter_api_key: str | None = field(default=None, repr=False)


def load_settings() -> Settings:
    """Reads the environment; the defaults suit running from a checkout."""
    return Settings(
        database_path=Path(
            os.getenv("PRELEGAL_DATABASE_PATH", REPO_ROOT / "backend/data/prelegal.db")
        ),
        static_dir=Path(os.getenv("PRELEGAL_STATIC_DIR", REPO_ROOT / "frontend/out")),
        openrouter_api_key=os.getenv("OPENROUTER_API_KEY") or None,
    )
