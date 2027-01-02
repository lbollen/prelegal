from pathlib import PurePath

from fastapi import HTTPException
from fastapi.staticfiles import StaticFiles
from starlette.responses import Response
from starlette.types import Scope


class FrontendFiles(StaticFiles):
    """Serves the exported frontend, leaving unknown API paths to return a JSON 404."""

    async def get_response(self, path: str, scope: Scope) -> Response:
        if PurePath(path).parts[:1] == ("api",):
            raise HTTPException(status_code=404)
        return await super().get_response(path, scope)
